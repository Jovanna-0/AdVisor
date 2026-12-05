"""Stage 3: Segment customers with K-Means, compare against Agglomerative Clustering, and compute 2D PCA."""

import json
import numpy as np
import pandas as pd
from sklearn.cluster import AgglomerativeClustering, KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import silhouette_score
from src import config


def load_clustering_data() -> tuple[pd.DataFrame, pd.DataFrame, np.ndarray]:
    """Load the scaled clustering features and unscaled customer stats for profiling."""
    clustering_df = pd.read_parquet(config.CLUSTERING_DATA_FILE)
    customer_df = pd.read_parquet(config.CUSTOMER_FEATURES_FILE)

    # Pull out only the numeric feature columns for scikit-learn
    feature_cols = [c for c in clustering_df.columns if c != "user_id"]
    X = clustering_df[feature_cols].to_numpy()
    return clustering_df[["user_id"]], customer_df, X


def sample_indices(n_rows: int) -> np.ndarray:
    """Pick a fixed random subset of row indices shared by both clustering evaluations."""
    sample_n = min(config.AGGLOMERATIVE_SAMPLE_SIZE, n_rows)
    rng = np.random.default_rng(config.RANDOM_STATE)
    return rng.choice(n_rows, size=sample_n, replace=False)


def run_kmeans(X: np.ndarray, eval_idx: np.ndarray) -> tuple[np.ndarray, float]:
    """Fit K-Means across all customers and score it on the shared evaluation sample."""
    print(f"[Clustering] Running K-Means (k={config.KMEANS_N_CLUSTERS}) on {len(X):,} customers...")

    # Fit on the full dataset so every customer gets a cluster label
    kmeans = KMeans(
        n_clusters=config.KMEANS_N_CLUSTERS,
        random_state=config.RANDOM_STATE,
        n_init="auto",
    )
    labels = kmeans.fit_predict(X)

    # Score on eval_idx to avoid an O(n^2) pairwise matrix and match Agglomerative's sample
    sil_score = float(silhouette_score(X[eval_idx], labels[eval_idx]))
    print(f"[Clustering] K-Means Silhouette Score ({len(eval_idx):,} sample): {sil_score:.4f}")
    return labels, sil_score


def run_agglomerative(X: np.ndarray, eval_idx: np.ndarray) -> float:
    """Fit Agglomerative Clustering on the shared sample and return its Silhouette Score."""
    print(f"[Clustering] Running Agglomerative Clustering on {len(eval_idx):,} sampled customers...")
    X_sample = X[eval_idx]

    # Hierarchical clustering builds a full distance matrix, so run it on the 10k sample
    agg = AgglomerativeClustering(n_clusters=config.KMEANS_N_CLUSTERS)
    agg_labels = agg.fit_predict(X_sample)

    # Compute Silhouette Score on the same sampled points
    sil_score = float(silhouette_score(X_sample, agg_labels))
    print(f"[Clustering] Agglomerative Silhouette Score ({len(eval_idx):,} sample): {sil_score:.4f}")
    return sil_score


def compute_pca(X: np.ndarray) -> np.ndarray:
    """Project the scaled feature matrix onto two principal components for scatter plotting."""
    print("[Clustering] Computing 2D PCA projection...")
    pca = PCA(n_components=2, random_state=config.RANDOM_STATE)
    return pca.fit_transform(X)


def build_cluster_profiles(customer_df: pd.DataFrame, assignments: pd.DataFrame) -> list[dict]:
    """Aggregate unscaled customer averages per cluster so each segment is readable."""
    # Join on user_id instead of relying on row position between files
    df = customer_df.merge(assignments[["user_id", "cluster"]], on="user_id", how="inner")

    # Compute cluster size and mean behavioral stats on the original dollar and count scales
    profiles = (
        df.groupby("cluster")
        .agg(
            customer_count=("user_id", "count"),
            avg_views=("total_views", "mean"),
            avg_carts=("total_carts", "mean"),
            avg_purchases=("total_purchases", "mean"),
            avg_spend=("total_spend", "mean"),
            avg_item_price=("avg_item_price", "mean"),
        )
        .round(2)
        .reset_index()
    )
    return profiles.to_dict(orient="records")


def run_clustering() -> None:
    """Run both clustering models, project 2D PCA coordinates, and save outputs."""
    user_ids, customer_df, X = load_clustering_data()

    # Draw one sample once so K-Means and Agglomerative are scored on the same customers
    eval_idx = sample_indices(len(X))
    kmeans_labels, kmeans_sil = run_kmeans(X, eval_idx)
    agg_sil = run_agglomerative(X, eval_idx)
    pca_coords = compute_pca(X)

    # Store per-customer cluster IDs and rounded 2D PCA coordinates
    assignments = user_ids.copy()
    assignments["cluster"] = kmeans_labels
    assignments["pca_x"] = pca_coords[:, 0].round(4)
    assignments["pca_y"] = pca_coords[:, 1].round(4)
    assignments.to_parquet(config.CLUSTER_ASSIGNMENTS_FILE, index=False)

    # Build human-readable summary stats from the saved cluster assignments
    profiles = build_cluster_profiles(customer_df, assignments)

    # Write model comparison scores and cluster summaries to JSON
    metrics = {
        "n_clusters": config.KMEANS_N_CLUSTERS,
        "evaluation_sample_size": int(len(eval_idx)),
        "kmeans_silhouette": round(kmeans_sil, 4),
        "agglomerative_silhouette": round(agg_sil, 4),
        "cluster_profiles": profiles,
    }
    with open(config.CLUSTERING_METRICS_FILE, "w") as f:
        json.dump(metrics, f, indent=2)

    print(f"[Clustering] Saved cluster assignments and metrics to {config.PROCESSED_DATA_DIR}")


if __name__ == "__main__":
    run_clustering()
