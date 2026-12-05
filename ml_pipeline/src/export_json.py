"""Stage 6: Export compact JSON files for the Next.js dashboard in web/public/data/."""

import json
from pathlib import Path
import numpy as np
import pandas as pd
from src import config


def _load_json(filepath: Path) -> dict:
    """Read a JSON metrics file from disk."""
    with open(filepath, "r") as f:
        return json.load(f)


def _write_json(filepath: Path, payload: dict) -> None:
    """Write a formatted JSON file and log its size in KB."""
    filepath.parent.mkdir(parents=True, exist_ok=True)
    with open(filepath, "w") as f:
        json.dump(payload, f, indent=2)
    size_kb = filepath.stat().st_size / 1024
    print(f"[Export] Wrote {filepath.name} ({size_kb:.1f} KB)")


def _format_category_label(category_code: str) -> str:
    """Extract the last segment of a dotted category code and convert it to title case."""
    leaf = category_code.split(".")[-1].replace("_", " ").strip()
    return leaf.title() if leaf else "Unknown"


def assign_persona_metadata(profiles: list[dict]) -> dict[int, dict]:
    """Label each cluster dynamically by spend and item price so names survive K-Means ID swaps."""
    # Sort clusters from highest to lowest average spend to identify buyer segments first
    ranked_by_spend = sorted(profiles, key=lambda p: p["avg_spend"], reverse=True)
    metadata: dict[int, dict] = {}

    # Top-spending cluster maps to repeat VIP buyers
    if len(ranked_by_spend) >= 1:
        vip_id = ranked_by_spend[0]["cluster"]
        metadata[vip_id] = {
            "name": "VIP Power Buyers",
            "description": "High-engagement repeat buyers with the largest average spend and multi-item baskets.",
            "recommended_action": "Loyalty rewards, early access drops, and high-margin accessory cross-sell bundles.",
        }

    # Second-highest spend cluster maps to focused buyers who convert with fewer views
    if len(ranked_by_spend) >= 2:
        buyer_id = ranked_by_spend[1]["cluster"]
        metadata[buyer_id] = {
            "name": "Decisive Buyers",
            "description": "Focused shoppers who convert quickly with few product views per purchase.",
            "recommended_action": "Post-purchase complementary product ads and streamlined one-click reorder promos.",
        }

    # Separate the remaining non-buyer segments by average browsed item price
    remaining = sorted(ranked_by_spend[2:], key=lambda p: p["avg_item_price"], reverse=True)
    if len(remaining) >= 1:
        metadata[remaining[0]["cluster"]] = {
            "name": "High-Ticket Window Shoppers",
            "description": "Non-converting browsers researching premium electronics with high average item prices.",
            "recommended_action": "Dynamic retargeting with financing options, price-drop alerts, and social proof.",
        }

    # Assign any remaining low-price browser clusters
    for idx, profile in enumerate(remaining[1:]):
        suffix = "" if idx == 0 else f" ({idx + 1})"
        metadata[profile["cluster"]] = {
            "name": f"Budget Browsers{suffix}",
            "description": "Casual low-spend visitors browsing lower-priced items with minimal cart activity.",
            "recommended_action": "Low-CPC awareness ads, starter bundle discounts, and free-shipping thresholds.",
        }

    return metadata


def export_overview(
    customer_df: pd.DataFrame,
    clustering_metrics: dict,
    association_metrics: dict,
    classification_metrics: dict,
) -> None:
    """Build overview.json with headline KPIs, model scores, and the top 8 categories."""
    total_customers = int(len(customer_df))
    buyers = int((customer_df["total_purchases"] > 0).sum())

    # Rank known product categories by customer count
    known_cats = customer_df[customer_df["preferred_category"] != "unknown"]
    top_categories = [
        {
            "category": cat,
            "label": _format_category_label(cat),
            "customer_count": int(cnt),
            "share_pct": round(float(cnt / total_customers * 100), 2),
        }
        for cat, cnt in known_cats["preferred_category"].value_counts().head(8).items()
    ]

    # Assemble top-level business stats and model summary numbers for the landing page
    payload = {
        "kpis": {
            "total_customers": total_customers,
            "total_events": int(customer_df["total_events"].sum()),
            "total_purchases": int(customer_df["total_purchases"].sum()),
            "total_revenue": round(float(customer_df["total_spend"].sum()), 2),
            "buyer_conversion_rate_pct": round(float(buyers / total_customers * 100), 2),
            "high_intent_retargeting_count": int(
                classification_metrics["high_intent_retargeting_count"]
            ),
        },
        "model_highlights": {
            "n_clusters": int(clustering_metrics["n_clusters"]),
            "kmeans_silhouette": clustering_metrics["kmeans_silhouette"],
            "agglomerative_silhouette": clustering_metrics["agglomerative_silhouette"],
            "association_rules_count": int(association_metrics["total_rules"]),
            "rf_roc_auc": classification_metrics["roc_auc"],
            "rf_f1_score": classification_metrics["f1_score"],
        },
        "top_categories": top_categories,
    }
    _write_json(config.WEB_OVERVIEW_FILE, payload)


def export_clusters(
    customer_df: pd.DataFrame,
    assignments_df: pd.DataFrame,
    clustering_metrics: dict,
) -> dict[int, dict]:
    """Build clusters.json with persona cards and a stratified 2D PCA scatter sample."""
    # Join customer stats and PCA coordinates on user_id
    merged = customer_df.merge(assignments_df, on="user_id", how="inner")
    total_customers = len(merged)
    persona_meta = assign_persona_metadata(clustering_metrics["cluster_profiles"])

    # Add persona labels, share percentages, and top 3 categories to each cluster profile
    personas = []
    for profile in clustering_metrics["cluster_profiles"]:
        cid = int(profile["cluster"])
        subset = merged[merged["cluster"] == cid]
        known = subset[subset["preferred_category"] != "unknown"]["preferred_category"]
        top_cats = [
            {"category": cat, "label": _format_category_label(cat), "count": int(cnt)}
            for cat, cnt in known.value_counts().head(3).items()
        ]
        meta = persona_meta[cid]
        personas.append(
            {
                **profile,
                "name": meta["name"],
                "description": meta["description"],
                "recommended_action": meta["recommended_action"],
                "customer_share_pct": round(float(profile["customer_count"] / total_customers * 100), 2),
                "top_categories": top_cats,
            }
        )

    # Sample evenly across clusters so smaller segments like VIP buyers still stand out on the scatter plot
    rng = np.random.default_rng(config.RANDOM_STATE)
    n_clusters = merged["cluster"].nunique()
    target_per_cluster = max(1, config.EXPORT_PCA_SAMPLE_SIZE // n_clusters)

    sampled_parts = []
    for _, group in merged.groupby("cluster"):
        take = min(len(group), target_per_cluster)
        idx = rng.choice(group.index.to_numpy(), size=take, replace=False)
        sampled_parts.append(merged.loc[idx])

    # Serialize 64-bit user_id values as strings so JavaScript does not round them
    pca_df = pd.concat(sampled_parts, ignore_index=True)
    pca_sample = [
        {
            "user_id": str(row["user_id"]),
            "cluster": int(row["cluster"]),
            "x": round(float(row["pca_x"]), 4),
            "y": round(float(row["pca_y"]), 4),
            "views": int(row["total_views"]),
            "spend": round(float(row["total_spend"]), 2),
        }
        for _, row in pca_df.iterrows()
    ]

    # Write clustering metrics, personas, and scatter points to clusters.json
    payload = {
        "n_clusters": int(clustering_metrics["n_clusters"]),
        "evaluation_sample_size": int(clustering_metrics["evaluation_sample_size"]),
        "kmeans_silhouette": clustering_metrics["kmeans_silhouette"],
        "agglomerative_silhouette": clustering_metrics["agglomerative_silhouette"],
        "personas": personas,
        "pca_sample": pca_sample,
    }
    _write_json(config.WEB_CLUSTERS_FILE, payload)
    return persona_meta


def export_associations(association_metrics: dict) -> None:
    """Build associations.json with graph nodes, directed edges, and top bundle rules."""
    edges = association_metrics.get("pairwise_graph_edges", [])

    # Count incoming and outgoing connections per category so the UI can size graph nodes
    degree_counts: dict[str, int] = {}
    for edge in edges:
        degree_counts[edge["source"]] = degree_counts.get(edge["source"], 0) + 1
        degree_counts[edge["target"]] = degree_counts.get(edge["target"], 0) + 1

    # Build node metadata sorted by connection count
    nodes = sorted(
        [
            {
                "id": cat,
                "label": _format_category_label(cat),
                "group": cat.split(".")[0],
                "degree": deg,
            }
            for cat, deg in degree_counts.items()
        ],
        key=lambda n: n["degree"],
        reverse=True,
    )

    # Combine benchmark timings, thresholds, graph structure, and full bundle rules
    payload = {
        "benchmark": association_metrics["benchmark"],
        "thresholds": association_metrics["thresholds"],
        "total_rules": int(association_metrics["total_rules"]),
        "graph": {
            "nodes": nodes,
            "edges": edges,
        },
        "top_rules": association_metrics.get("top_rules", []),
    }
    _write_json(config.WEB_ASSOCIATIONS_FILE, payload)


def _format_audience_records(df: pd.DataFrame, persona_meta: dict[int, dict]) -> list[dict]:
    """Convert a slice of scored customers into plain dicts with string user IDs for the web table."""
    return [
        {
            "user_id": str(row["user_id"]),
            "cluster": int(row["cluster"]),
            "persona": persona_meta[int(row["cluster"])]["name"],
            "preferred_category": row["preferred_category"],
            "category_label": _format_category_label(row["preferred_category"]),
            "total_views": int(row["total_views"]),
            "total_sessions": int(row["total_sessions"]),
            "avg_item_price": round(float(row["avg_item_price"]), 2),
            "total_spend": round(float(row["total_spend"]), 2),
            "propensity_score": round(float(row["propensity_score"]), 4),
            "propensity_tier": row["propensity_tier"],
        }
        for _, row in df.iterrows()
    ]


def _summarize_audience(df: pd.DataFrame, persona_meta: dict[int, dict], title: str, goal: str) -> dict:
    """Compute summary stats for a campaign segment and attach the top sample customers."""
    # Find the most common known category in this audience
    known_cats = df[df["preferred_category"] != "unknown"]["preferred_category"]
    top_cat = known_cats.mode().iloc[0] if not known_cats.empty else "unknown"

    return {
        "title": title,
        "goal": goal,
        "audience_size": int(len(df)),
        "avg_propensity": round(float(df["propensity_score"].mean()), 4) if len(df) else 0.0,
        "avg_views": round(float(df["total_views"].mean()), 2) if len(df) else 0.0,
        "avg_item_price": round(float(df["avg_item_price"].mean()), 2) if len(df) else 0.0,
        "top_category": top_cat,
        "top_category_label": _format_category_label(top_cat),
        "sample_customers": _format_audience_records(
            df.head(config.EXPORT_AUDIENCE_LIMIT),
            persona_meta,
        ),
    }


def export_campaigns(
    customer_df: pd.DataFrame,
    assignments_df: pd.DataFrame,
    predictions_df: pd.DataFrame,
    classification_metrics: dict,
    persona_meta: dict[int, dict],
) -> None:
    """Build campaigns.json with Random Forest metrics and three campaign audience lists."""
    # Join propensity scores, cluster assignments, and customer stats onto one table
    scored = (
        predictions_df.merge(
            assignments_df[["user_id", "cluster"]],
            on="user_id",
            how="inner",
        )
        .merge(
            customer_df[
                [
                    "user_id",
                    "total_views",
                    "total_sessions",
                    "avg_item_price",
                    "total_spend",
                    "preferred_category",
                ]
            ],
            on="user_id",
            how="inner",
        )
    )

    # Segment 1: view-only shoppers with High predicted conversion intent
    retargeting_df = scored[
        (scored["actual_target"] == 0) & (scored["propensity_tier"] == "High")
    ].sort_values(by=["propensity_score", "total_views"], ascending=[False, False])

    # Segment 2: VIP Power Buyers ranked by total historical spend
    vip_cluster_ids = [
        cid for cid, meta in persona_meta.items() if meta["name"] == "VIP Power Buyers"
    ]
    vip_df = scored[scored["cluster"].isin(vip_cluster_ids)].sort_values(
        by=["total_spend", "propensity_score"],
        ascending=[False, False],
    )

    # Segment 3: High-Ticket Window Shoppers who have not converted yet but show Medium or High intent
    high_ticket_ids = [
        cid
        for cid, meta in persona_meta.items()
        if meta["name"] == "High-Ticket Window Shoppers"
    ]
    high_ticket_df = scored[
        (scored["cluster"].isin(high_ticket_ids))
        & (scored["actual_target"] == 0)
        & (scored["propensity_tier"].isin(["High", "Medium"]))
    ].sort_values(by=["propensity_score", "avg_item_price"], ascending=[False, False])

    # Package classifier scores, tier totals, and all three audience payloads
    payload = {
        "model_metrics": {
            "model": classification_metrics["model"],
            "train_samples": classification_metrics["train_samples"],
            "test_samples": classification_metrics["test_samples"],
            "positive_rate": classification_metrics["positive_rate"],
            "accuracy": classification_metrics["accuracy"],
            "precision": classification_metrics["precision"],
            "recall": classification_metrics["recall"],
            "f1_score": classification_metrics["f1_score"],
            "roc_auc": classification_metrics["roc_auc"],
            "pr_auc": classification_metrics["pr_auc"],
            "confusion_matrix": classification_metrics["confusion_matrix"],
            "feature_importances": classification_metrics["feature_importances"],
        },
        "propensity_tier_counts": classification_metrics["propensity_tier_counts"],
        "audiences": {
            "high_intent_retargeting": _summarize_audience(
                retargeting_df,
                persona_meta,
                title="High-Intent Retargeting",
                goal="Convert view-only shoppers with >=70% predicted cart/purchase intent.",
            ),
            "vip_loyalty": _summarize_audience(
                vip_df,
                persona_meta,
                title="VIP Cross-Sell & Loyalty",
                goal="Retain top-spending buyers with bundled accessory recommendations.",
            ),
            "high_ticket_window_shoppers": _summarize_audience(
                high_ticket_df,
                persona_meta,
                title="High-Ticket Window Shoppers",
                goal="Nudge premium product researchers with price-drop alerts or financing offers.",
            ),
        },
    }
    _write_json(config.WEB_CAMPAIGNS_FILE, payload)


def run_export() -> None:
    """Load processed Parquet and JSON outputs from Stages 1-5 and write all four web JSON files."""
    print(f"[Export] Building lightweight web artifacts in {config.WEB_DATA_DIR}...")
    config.WEB_DATA_DIR.mkdir(parents=True, exist_ok=True)

    # Load customer-level tables produced by preprocessing, clustering, and classification
    customer_df = pd.read_parquet(config.CUSTOMER_FEATURES_FILE)
    assignments_df = pd.read_parquet(config.CLUSTER_ASSIGNMENTS_FILE)
    predictions_df = pd.read_parquet(config.CLASSIFICATION_PREDICTIONS_FILE)

    # Load summary metrics from the three modeling stages
    clustering_metrics = _load_json(config.CLUSTERING_METRICS_FILE)
    association_metrics = _load_json(config.ASSOCIATION_METRICS_FILE)
    classification_metrics = _load_json(config.CLASSIFICATION_METRICS_FILE)

    # Write each frontend JSON file; reuse persona_meta from export_clusters for campaign labels
    export_overview(
        customer_df,
        clustering_metrics,
        association_metrics,
        classification_metrics,
    )
    persona_meta = export_clusters(customer_df, assignments_df, clustering_metrics)
    export_associations(association_metrics)
    export_campaigns(
        customer_df,
        assignments_df,
        predictions_df,
        classification_metrics,
        persona_meta,
    )
    print(f"[Export] All web JSON artifacts ready in {config.WEB_DATA_DIR}")


if __name__ == "__main__":
    run_export()
