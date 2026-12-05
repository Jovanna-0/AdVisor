"""Shared paths, thresholds, and model settings for the AdVisor pipeline."""

from pathlib import Path

# Resolve folders relative to ml_pipeline/ so scripts work from any working directory
BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DATA_DIR = BASE_DIR / "data" / "raw"
PROCESSED_DATA_DIR = BASE_DIR / "data" / "processed"
WEB_DATA_DIR = BASE_DIR.parent / "web" / "public" / "data"

# Raw Kaggle input CSV (read-only)
RAW_EVENTS_FILE = RAW_DATA_DIR / "events.csv"

# Stage 1 outputs: cleaned event log and one-row-per-customer summary table
CLEANED_EVENTS_FILE = PROCESSED_DATA_DIR / "cleaned_events.parquet"
CUSTOMER_FEATURES_FILE = PROCESSED_DATA_DIR / "customer_features.parquet"

# User activity bounds used to drop single-click visits and bot-like traffic
MIN_EVENTS_PER_USER = 2
MAX_EVENTS_PER_USER = 1000

# Category grouping cutoff and valid event labels for the electronics dataset
CATEGORY_MIN_SHARE = 0.03          # Categories at or below 3% share collapse into "other"
POSITIVE_EVENTS = {"cart", "purchase"}
NEGATIVE_EVENTS = {"view"}

# Shared random seed and clustering settings
RANDOM_STATE = 42
KMEANS_N_CLUSTERS = 4
AGGLOMERATIVE_SAMPLE_SIZE = 10000  # Cap pairwise distance memory for Agglomerative Clustering

# Market basket mining cutoffs for Apriori and FP-Growth
ASSOC_MIN_SUPPORT = 0.02           # Category set must appear in at least 2% of multi-category sessions
ASSOC_MIN_CONFIDENCE = 0.25        # Consequent must follow the antecedent at least 25% of the time
ASSOC_MIN_LIFT = 1.2               # Drop rules close to random co-occurrence (lift <= 1.0)
ASSOC_TOP_RULES_LIMIT = 50         # Max rules saved in the summary JSON for the web app

# Random Forest split ratio and regularization settings
RF_TEST_SIZE = 0.20                # Hold out 20% of customers for stratified evaluation
RF_N_ESTIMATORS = 150              # Tree count
RF_MAX_DEPTH = 12                  # Cap tree depth so probabilities stay well calibrated
RF_MIN_SAMPLES_LEAF = 20           # Require at least 20 customers per leaf to reduce overfitting

# Row caps for static JSON files committed to the Next.js app
EXPORT_PCA_SAMPLE_SIZE = 2000      # Total scatter plot points split evenly across clusters
EXPORT_AUDIENCE_LIMIT = 100        # Max sample customers stored per campaign audience

# Stage 2 outputs: model-ready matrices built during transformation
CLUSTERING_DATA_FILE = PROCESSED_DATA_DIR / "clustering_features.parquet"
BASKET_MATRIX_FILE = PROCESSED_DATA_DIR / "session_baskets.parquet"
CLASSIFICATION_DATA_FILE = PROCESSED_DATA_DIR / "classification_data.parquet"

# Stages 3-5 outputs: model predictions, rules, and evaluation summaries
CLUSTER_ASSIGNMENTS_FILE = PROCESSED_DATA_DIR / "cluster_assignments.parquet"
CLUSTERING_METRICS_FILE = PROCESSED_DATA_DIR / "clustering_metrics.json"
ASSOCIATION_RULES_FILE = PROCESSED_DATA_DIR / "association_rules.parquet"
ASSOCIATION_METRICS_FILE = PROCESSED_DATA_DIR / "association_metrics.json"
CLASSIFICATION_PREDICTIONS_FILE = PROCESSED_DATA_DIR / "classification_predictions.parquet"
CLASSIFICATION_METRICS_FILE = PROCESSED_DATA_DIR / "classification_metrics.json"

# Stage 6 outputs: static JSON files loaded directly by the Next.js frontend
WEB_OVERVIEW_FILE = WEB_DATA_DIR / "overview.json"
WEB_CLUSTERS_FILE = WEB_DATA_DIR / "clusters.json"
WEB_ASSOCIATIONS_FILE = WEB_DATA_DIR / "associations.json"
WEB_CAMPAIGNS_FILE = WEB_DATA_DIR / "campaigns.json"
