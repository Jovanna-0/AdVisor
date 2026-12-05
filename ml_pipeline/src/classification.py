"""Stage 5: Predict customer cart and purchase intent with a Random Forest classifier."""

import json
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from src import config


def load_classification_data() -> tuple[pd.Series, pd.DataFrame, pd.Series]:
    """Read the classification table and separate user IDs, input features, and target labels."""
    df = pd.read_parquet(config.CLASSIFICATION_DATA_FILE)
    feature_cols = [c for c in df.columns if c not in ("user_id", "target")]
    return df["user_id"], df[feature_cols], df["target"]


def train_random_forest(
    X_train: pd.DataFrame,
    y_train: pd.Series,
) -> RandomForestClassifier:
    """Train a regularized, class-balanced Random Forest on the training split."""
    print(
        f"[Classification] Training Random Forest "
        f"(trees={config.RF_N_ESTIMATORS}, max_depth={config.RF_MAX_DEPTH}) "
        f"on {len(X_train):,} customers..."
    )

    # Cap depth and leaf size to limit overfitting; weight classes to counter the 78/22 imbalance
    model = RandomForestClassifier(
        n_estimators=config.RF_N_ESTIMATORS,
        max_depth=config.RF_MAX_DEPTH,
        min_samples_leaf=config.RF_MIN_SAMPLES_LEAF,
        class_weight="balanced",
        random_state=config.RANDOM_STATE,
        n_jobs=-1,
    )
    model.fit(X_train, y_train)
    return model


def evaluate_model(
    model: RandomForestClassifier,
    X_test: pd.DataFrame,
    y_test: pd.Series,
) -> dict:
    """Score the trained model on the holdout test split and rank feature importances."""
    # Generate hard class predictions (0.50 cutoff) and positive-class probabilities
    y_pred = model.predict(X_test)
    y_prob = model.predict_proba(X_test)[:, 1]

    # Unpack the 2x2 confusion matrix into plain counts
    tn, fp, fn, tp = confusion_matrix(y_test, y_pred).ravel()

    # Sort input features from highest to lowest Gini importance
    feature_importances = sorted(
        [
            {"feature": col, "importance": round(float(imp), 4)}
            for col, imp in zip(X_test.columns, model.feature_importances_)
        ],
        key=lambda item: item["importance"],
        reverse=True,
    )

    # Collect threshold-based and ranking metrics in one dictionary
    metrics = {
        "test_samples": int(len(y_test)),
        "positive_rate": round(float(y_test.mean()), 4),
        "accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
        "precision": round(float(precision_score(y_test, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, y_pred, zero_division=0)), 4),
        "f1_score": round(float(f1_score(y_test, y_pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_test, y_prob)), 4),
        "pr_auc": round(float(average_precision_score(y_test, y_prob)), 4),
        "confusion_matrix": {
            "tn": int(tn),
            "fp": int(fp),
            "fn": int(fn),
            "tp": int(tp),
        },
        "feature_importances": feature_importances,
    }
    print(
        f"[Classification] Holdout ROC-AUC: {metrics['roc_auc']:.4f} | "
        f"PR-AUC: {metrics['pr_auc']:.4f} | F1: {metrics['f1_score']:.4f} "
        f"(Precision: {metrics['precision']:.4f}, Recall: {metrics['recall']:.4f})"
    )
    return metrics


def assign_propensity_tier(scores: np.ndarray) -> list[str]:
    """Group predicted conversion probabilities into High (>=0.70), Medium (>=0.45), and Low tiers."""
    return np.select(
        [scores >= 0.70, scores >= 0.45],
        ["High", "Medium"],
        default="Low",
    ).tolist()


def build_predictions_table(
    model: RandomForestClassifier,
    user_ids: pd.Series,
    X: pd.DataFrame,
    y: pd.Series,
    test_idx: pd.Index,
) -> pd.DataFrame:
    """Attach predicted probabilities, tiers, and train/test split flags to every customer."""
    probs = model.predict_proba(X)[:, 1]
    preds = (probs >= 0.50).astype(int)

    # Keep the split label alongside scores so downstream code can filter to holdout rows if needed
    predictions = pd.DataFrame(
        {
            "user_id": user_ids.values,
            "actual_target": y.values,
            "predicted_target": preds,
            "propensity_score": np.round(probs, 4),
            "propensity_tier": assign_propensity_tier(probs),
            "split": np.where(X.index.isin(test_idx), "test", "train"),
        }
    )
    return predictions


def run_classification() -> None:
    """Split data, train and score the Random Forest, and save predictions and metrics."""
    user_ids, X, y = load_classification_data()

    # Keep the same positive class ratio in both train and test partitions
    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=config.RF_TEST_SIZE,
        stratify=y,
        random_state=config.RANDOM_STATE,
    )

    # Fit on training rows, evaluate on test rows, and score the full table
    model = train_random_forest(X_train, y_train)
    eval_metrics = evaluate_model(model, X_test, y_test)
    predictions_df = build_predictions_table(model, user_ids, X, y, X_test.index)

    # Save customer-level propensity scores for campaign list export
    predictions_df.to_parquet(config.CLASSIFICATION_PREDICTIONS_FILE, index=False)

    # Count customers per propensity tier and count view-only shoppers with High predicted intent
    tier_counts = (
        predictions_df["propensity_tier"]
        .value_counts()
        .reindex(["High", "Medium", "Low"], fill_value=0)
        .to_dict()
    )
    retarget_candidates = int(
        (
            (predictions_df["actual_target"] == 0)
            & (predictions_df["propensity_tier"] == "High")
        ).sum()
    )

    # Save model settings, holdout scores, and tier summaries as JSON
    metrics_payload = {
        "model": "RandomForestClassifier",
        "hyperparameters": {
            "n_estimators": config.RF_N_ESTIMATORS,
            "max_depth": config.RF_MAX_DEPTH,
            "min_samples_leaf": config.RF_MIN_SAMPLES_LEAF,
            "class_weight": "balanced",
            "test_size": config.RF_TEST_SIZE,
        },
        "train_samples": int(len(X_train)),
        **eval_metrics,
        "propensity_tier_counts": {k: int(v) for k, v in tier_counts.items()},
        "high_intent_retargeting_count": retarget_candidates,
    }
    with open(config.CLASSIFICATION_METRICS_FILE, "w") as f:
        json.dump(metrics_payload, f, indent=2)

    print(
        f"[Classification] Saved predictions and metrics to {config.PROCESSED_DATA_DIR} "
        f"(High-intent retargeting candidates: {retarget_candidates:,})"
    )


if __name__ == "__main__":
    run_classification()
