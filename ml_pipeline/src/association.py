"""Stage 4: Mine product category association rules with Apriori and FP-Growth."""

import json
import time
import pandas as pd
from mlxtend.frequent_patterns import apriori, association_rules, fpgrowth
from src import config


def load_session_baskets() -> pd.DataFrame:
    """Read the session-by-category basket table and cast all columns to bool."""
    basket_df = pd.read_parquet(config.BASKET_MATRIX_FILE)
    # mlxtend runs faster on boolean matrices and warns when given integer 0/1 columns
    return basket_df.astype(bool)


def mine_frequent_itemsets(basket_df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """Run Apriori and FP-Growth on the same baskets, time both, and check that their results match."""
    print(
        f"[Association] Mining frequent itemsets on {len(basket_df):,} sessions "
        f"(min_support={config.ASSOC_MIN_SUPPORT})..."
    )

    # Time Apriori (level-by-level candidate generation)
    t0 = time.perf_counter()
    apriori_itemsets = apriori(
        basket_df,
        min_support=config.ASSOC_MIN_SUPPORT,
        use_colnames=True,
    )
    apriori_ms = (time.perf_counter() - t0) * 1000

    # Time FP-Growth (prefix-tree mining without explicit candidate scans)
    t0 = time.perf_counter()
    fpgrowth_itemsets = fpgrowth(
        basket_df,
        min_support=config.ASSOC_MIN_SUPPORT,
        use_colnames=True,
    )
    fpgrowth_ms = (time.perf_counter() - t0) * 1000

    # Verify both algorithms found the exact same frequent itemsets
    apriori_set = set(apriori_itemsets["itemsets"])
    fpgrowth_set = set(fpgrowth_itemsets["itemsets"])
    exact_match = apriori_set == fpgrowth_set

    # Package runtime and coverage stats for the algorithm comparison card
    benchmark = {
        "sessions_analyzed": int(len(basket_df)),
        "unique_categories": int(basket_df.shape[1]),
        "min_support": config.ASSOC_MIN_SUPPORT,
        "frequent_itemsets_count": int(len(fpgrowth_itemsets)),
        "apriori_runtime_ms": round(apriori_ms, 2),
        "fpgrowth_runtime_ms": round(fpgrowth_ms, 2),
        "algorithms_match": exact_match,
    }
    print(
        f"[Association] Found {len(fpgrowth_itemsets):,} itemsets | "
        f"Apriori: {apriori_ms:.1f}ms, FP-Growth: {fpgrowth_ms:.1f}ms (match={exact_match})"
    )
    return fpgrowth_itemsets, benchmark


def generate_rules(frequent_itemsets: pd.DataFrame) -> pd.DataFrame:
    """Turn frequent itemsets into filtered, ranked rules ready for Parquet and JSON export."""
    output_cols = [
        "antecedents",
        "consequents",
        "antecedent_len",
        "consequent_len",
        "support",
        "confidence",
        "lift",
        "leverage",
    ]

    # Stop early if no itemset has at least two categories, since mlxtend expects pairs or larger
    has_pairs = (frequent_itemsets["itemsets"].str.len() >= 2).any()
    if frequent_itemsets.empty or not has_pairs:
        print("[Association] No multi-item frequent itemsets found; skipping rule generation.")
        return pd.DataFrame(columns=output_cols)

    # Generate all candidate rules meeting the minimum confidence cutoff
    rules = association_rules(
        frequent_itemsets,
        metric="confidence",
        min_threshold=config.ASSOC_MIN_CONFIDENCE,
    )

    # Filter out weak co-occurrences whose lift falls below ASSOC_MIN_LIFT
    rules = rules[rules["lift"] >= config.ASSOC_MIN_LIFT].copy()
    if rules.empty:
        return pd.DataFrame(columns=output_cols)

    # Convert frozenset columns to sorted lists because JSON and Parquet cannot write raw frozensets
    rules["antecedents"] = rules["antecedents"].apply(lambda s: sorted(s))
    rules["consequents"] = rules["consequents"].apply(lambda s: sorted(s))
    rules["antecedent_len"] = rules["antecedents"].str.len()
    rules["consequent_len"] = rules["consequents"].str.len()

    # Sort strongest associations to the top and round metrics for cleaner output
    rules = rules[output_cols].sort_values(
        by=["lift", "confidence", "support"],
        ascending=[False, False, False],
    )
    for col in ["support", "confidence", "lift", "leverage"]:
        rules[col] = rules[col].round(4)

    rules = rules.reset_index(drop=True)
    print(
        f"[Association] Retained {len(rules):,} rules "
        f"(confidence>={config.ASSOC_MIN_CONFIDENCE}, lift>={config.ASSOC_MIN_LIFT})"
    )
    return rules


def build_pairwise_graph_edges(rules_df: pd.DataFrame) -> list[dict]:
    """Pull out single-item-to-single-item rules as directed edges for the frontend graph."""
    if rules_df.empty:
        return []

    # Keep only 1-to-1 rules so each edge connects two individual category nodes
    pairwise = rules_df[
        (rules_df["antecedent_len"] == 1) & (rules_df["consequent_len"] == 1)
    ].head(config.ASSOC_TOP_RULES_LIMIT)

    # Convert each row into a plain dictionary with native Python floats
    return [
        {
            "source": row["antecedents"][0],
            "target": row["consequents"][0],
            "support": float(row["support"]),
            "confidence": float(row["confidence"]),
            "lift": float(row["lift"]),
        }
        for _, row in pairwise.iterrows()
    ]


def run_association() -> None:
    """Mine frequent itemsets, build association rules, and write Parquet and JSON outputs."""
    basket_df = load_session_baskets()
    frequent_itemsets, benchmark = mine_frequent_itemsets(basket_df)
    rules_df = generate_rules(frequent_itemsets)

    # Save the full rule table for inspection or custom downstream queries
    rules_df.to_parquet(config.ASSOCIATION_RULES_FILE, index=False)

    # Trim the JSON summary to the top rules and pairwise edges
    top_rules = rules_df.head(config.ASSOC_TOP_RULES_LIMIT).to_dict(orient="records")
    pairwise_edges = build_pairwise_graph_edges(rules_df)

    # Write benchmark stats, cutoffs, top rules, and graph edges to JSON
    metrics = {
        "benchmark": benchmark,
        "thresholds": {
            "min_support": config.ASSOC_MIN_SUPPORT,
            "min_confidence": config.ASSOC_MIN_CONFIDENCE,
            "min_lift": config.ASSOC_MIN_LIFT,
        },
        "total_rules": int(len(rules_df)),
        "pairwise_edges_count": int(len(pairwise_edges)),
        "top_rules": top_rules,
        "pairwise_graph_edges": pairwise_edges,
    }
    with open(config.ASSOCIATION_METRICS_FILE, "w") as f:
        json.dump(metrics, f, indent=2)

    print(f"[Association] Saved rules and metrics to {config.PROCESSED_DATA_DIR}")


if __name__ == "__main__":
    run_association()
