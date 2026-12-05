"""Stage 2: Transform cleaned data into model-ready matrices for clustering, rules, and classification."""

import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler
from src import config

# Behavioral columns scaled for clustering (excludes total_events because it duplicates the count sum)
NUMERICAL_COLS = [
    "total_views",
    "total_carts",
    "total_purchases",
    "total_sessions",
    "avg_item_price",
    "total_spend",
]


def group_rare_categories(series: pd.Series, min_share: float = config.CATEGORY_MIN_SHARE) -> pd.Series:
    """Merge categories at or below min_share into 'other' to avoid sparse dummy columns."""
    shares = series.value_counts(normalize=True)
    rare_cats = shares[shares <= min_share].index
    return series.where(~series.isin(rare_cats), "other")


def build_clustering_matrix(customer_df: pd.DataFrame) -> pd.DataFrame:
    """Scale numerical customer metrics and one-hot encode preferred categories for clustering."""
    print("[Transformation] Building Z-score scaled & one-hot encoded matrix for clustering...")
    df = customer_df.copy()

    # Collapse long-tail categories before dummy encoding so K-Means stays low-dimensional
    df["preferred_category_grouped"] = group_rare_categories(df["preferred_category"])

    # Convert grouped categories into 0/1 indicator columns
    cat_dummies = pd.get_dummies(
        df["preferred_category_grouped"],
        prefix="cat",
        dtype=int,
    )

    # Apply log1p before Z-scoring so heavy right-tailed spend and view counts do not create tiny outlier clusters
    scaler = StandardScaler()
    log_num = np.log1p(df[NUMERICAL_COLS])
    scaled_num = pd.DataFrame(
        scaler.fit_transform(log_num),
        columns=[f"{col}_z" for col in NUMERICAL_COLS],
        index=df.index,
    )

    # Keep user_id alongside the feature matrix so downstream stages can join safely by ID
    clustering_df = pd.concat([df[["user_id"]], scaled_num, cat_dummies], axis=1)
    print(f"[Transformation] Clustering matrix shape: {clustering_df.shape}")
    return clustering_df


def build_session_baskets(events_df: pd.DataFrame) -> pd.DataFrame:
    """Create a boolean session-by-category matrix for market basket rule mining."""
    print("[Transformation] Building sparse boolean session baskets for association rules...")

    # Drop unknown categories so mined rules only connect real product groups
    valid = events_df[events_df["category_code"] != "unknown"][
        ["user_session", "category_code"]
    ].dropna()

    # Keep sessions with at least two distinct categories since single-category visits form no pairs
    session_cat_counts = valid.groupby("user_session")["category_code"].nunique()
    multi_item_sessions = session_cat_counts[session_cat_counts >= 2].index
    valid = valid[valid["user_session"].isin(multi_item_sessions)]

    # Pivot into True/False presence indicators indexed by user_session
    basket = (
        valid.groupby(["user_session", "category_code"])
        .size()
        .unstack(fill_value=0)
        .gt(0)
    )

    print(f"[Transformation] Session basket matrix shape: {basket.shape}")
    return basket


def build_classification_dataset(customer_df: pd.DataFrame) -> pd.DataFrame:
    """Build a leak-free feature table and binary purchase-intent target for Random Forest."""
    print("[Transformation] Formulating binary target variable (1: cart/purchase, 0: view-only)...")

    # Keep customers with at least MIN_EVENTS_PER_USER views; otherwise <=1 view would guarantee target=1
    df = customer_df[customer_df["total_views"] >= config.MIN_EVENTS_PER_USER].copy()

    # Label customers as positive (1) if they ever added to cart or completed a purchase
    df["target"] = ((df["total_carts"] > 0) | (df["total_purchases"] > 0)).astype(int)

    # Group rare categories on this filtered cohort and one-hot encode them
    df["preferred_category_grouped"] = group_rare_categories(df["preferred_category"])
    cat_dummies = pd.get_dummies(
        df["preferred_category_grouped"],
        prefix="cat",
        dtype=int,
    )

    # Keep only pre-conversion browsing features as predictors; omit cart, purchase, and spend columns
    safe_features = df[["user_id", "total_views", "total_sessions", "avg_item_price", "target"]]
    clf_df = pd.concat([safe_features, cat_dummies], axis=1)

    pos_rate = clf_df["target"].mean() * 100
    print(f"[Transformation] Classification dataset shape: {clf_df.shape} (Positive class: {pos_rate:.2f}%)")
    return clf_df


def run_transformation() -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Load Stage 1 tables, build all three model datasets, and save them as Parquet."""
    events_df = pd.read_parquet(config.CLEANED_EVENTS_FILE)
    customer_df = pd.read_parquet(config.CUSTOMER_FEATURES_FILE)

    # Build the separate feature representations needed by Stages 3, 4, and 5
    clustering_df = build_clustering_matrix(customer_df)
    basket_df = build_session_baskets(events_df)
    clf_df = build_classification_dataset(customer_df)

    # Save basket_df with its user_session index intact; save the customer tables without index
    clustering_df.to_parquet(config.CLUSTERING_DATA_FILE, index=False)
    basket_df.to_parquet(config.BASKET_MATRIX_FILE)
    clf_df.to_parquet(config.CLASSIFICATION_DATA_FILE, index=False)

    print(f"[Transformation] Saved transformed datasets to {config.PROCESSED_DATA_DIR}")
    return clustering_df, basket_df, clf_df


if __name__ == "__main__":
    run_transformation()
