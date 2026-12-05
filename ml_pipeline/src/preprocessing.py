"""Stage 1: Load raw clickstream events, clean bad rows, and aggregate customer stats."""

from pathlib import Path
import pandas as pd
from src import config


def load_raw_data(filepath: Path | str = config.RAW_EVENTS_FILE) -> pd.DataFrame:
    """Read the raw Kaggle CSV from disk and fail early if it is missing."""
    filepath = Path(filepath)
    if not filepath.exists():
        raise FileNotFoundError(
            f"Raw dataset not found at {filepath}. "
            "Download the Kaggle CSV and place it in ml_pipeline/data/raw/events.csv"
        )
    print(f"[Preprocessing] Loading raw data from {filepath}...")
    return pd.read_csv(filepath)


def clean_events(df: pd.DataFrame) -> pd.DataFrame:
    """Remove duplicates, malformed rows, and extreme-activity users from raw events."""
    initial_rows = len(df)

    # Drop exact duplicate log lines before computing any counts
    df = df.drop_duplicates()

    # Every downstream join and session count needs these four identifiers
    df = df.dropna(subset=["user_id", "event_type", "product_id", "user_session"])

    # Normalize text columns to lowercase and replace blank categories or brands with "unknown"
    for col in ["category_code", "brand", "event_type"]:
        if col in df.columns:
            df[col] = (
                df[col]
                .fillna("unknown")
                .astype(str)
                .str.strip()
                .str.lower()
            )

    # Filter out any unexpected event labels outside the configured set
    valid_events = config.POSITIVE_EVENTS | config.NEGATIVE_EVENTS
    df = df[df["event_type"].isin(valid_events)]

    # Parse timestamps and prices, then drop rows that fail parsing or carry negative prices
    df["event_time"] = pd.to_datetime(df["event_time"], errors="coerce")
    df["price"] = pd.to_numeric(df["price"], errors="coerce")
    df = df.dropna(subset=["event_time", "price"])
    df = df[df["price"] >= 0]

    # Exclude one-click visits and bot-scale accounts that distort customer averages
    user_counts = df["user_id"].value_counts()
    valid_users = user_counts[
        (user_counts >= config.MIN_EVENTS_PER_USER)
        & (user_counts <= config.MAX_EVENTS_PER_USER)
    ].index
    df = df[df["user_id"].isin(valid_users)].copy()

    print(
        f"[Preprocessing] Cleaned events: {initial_rows:,} -> {len(df):,} rows "
        f"({df['user_id'].nunique():,} unique customers)"
    )
    return df


def build_customer_features(df: pd.DataFrame) -> pd.DataFrame:
    """Roll up cleaned event rows into a one-row-per-customer summary table."""
    print("[Preprocessing] Aggregating customer-level behavioral features...")

    # Pivot event types into separate view, cart, and purchase count columns
    event_pivot = (
        df.pivot_table(
            index="user_id",
            columns="event_type",
            values="product_id",
            aggfunc="count",
            fill_value=0,
        )
        .reset_index()
    )

    # Add zero-filled columns if an event type never appeared in a small test slice
    for ev in ["view", "cart", "purchase"]:
        if ev not in event_pivot.columns:
            event_pivot[ev] = 0

    event_pivot = event_pivot.rename(
        columns={
            "view": "total_views",
            "cart": "total_carts",
            "purchase": "total_purchases",
        }
    )

    # Compute total activity, distinct session count, and mean interacted item price
    behavior_stats = (
        df.groupby("user_id")
        .agg(
            total_events=("event_type", "count"),
            total_sessions=("user_session", "nunique"),
            avg_item_price=("price", "mean"),
        )
        .reset_index()
    )

    # Sum price across purchase events only to measure actual customer spend
    purchases = df[df["event_type"] == "purchase"]
    spend_stats = (
        purchases.groupby("user_id")["price"]
        .sum()
        .reset_index(name="total_spend")
    )

    # Pick each customer's most frequent known category; fall back to "unknown" after merging
    known_cats = df[df["category_code"] != "unknown"]
    top_category = (
        known_cats.groupby("user_id")["category_code"]
        .agg(lambda s: s.mode().iloc[0])
        .reset_index(name="preferred_category")
    )

    # Combine all aggregates onto the full customer index
    customers = (
        event_pivot.merge(behavior_stats, on="user_id", how="left")
        .merge(spend_stats, on="user_id", how="left")
        .merge(top_category, on="user_id", how="left")
    )

    # Fill missing spend for non-buyers and missing category for customers with only unknown items
    customers["total_spend"] = customers["total_spend"].fillna(0.0)
    customers["preferred_category"] = customers["preferred_category"].fillna("unknown")

    print(f"[Preprocessing] Built customer feature table: {customers.shape}")
    return customers


def run_preprocessing() -> tuple[pd.DataFrame, pd.DataFrame]:
    """Run cleaning and feature aggregation, then save both Parquet outputs."""
    config.PROCESSED_DATA_DIR.mkdir(parents=True, exist_ok=True)

    # Execute the three stage-1 steps in order
    raw_df = load_raw_data()
    cleaned_df = clean_events(raw_df)
    customer_df = build_customer_features(cleaned_df)

    # Write intermediate Parquet tables used by transformation and modeling stages
    cleaned_df.to_parquet(config.CLEANED_EVENTS_FILE, index=False)
    customer_df.to_parquet(config.CUSTOMER_FEATURES_FILE, index=False)
    print(f"[Preprocessing] Saved outputs to {config.PROCESSED_DATA_DIR}")

    return cleaned_df, customer_df


if __name__ == "__main__":
    run_preprocessing()
