"""Run the full AdVisor ML pipeline from raw CSV events to web JSON exports."""

import argparse
import time
from collections.abc import Callable
from src.association import run_association
from src.classification import run_classification
from src.clustering import run_clustering
from src.export_json import run_export
from src.preprocessing import run_preprocessing
from src.transformation import run_transformation

# Ordered pipeline stages; each stage reads outputs written by earlier ones
STAGES: list[tuple[str, Callable[[], object]]] = [
    ("preprocessing", run_preprocessing),
    ("transformation", run_transformation),
    ("clustering", run_clustering),
    ("association", run_association),
    ("classification", run_classification),
    ("export", run_export),
]


def parse_args() -> argparse.Namespace:
    """Parse optional CLI flags to run the whole pipeline or a subset of stages."""
    stage_names = [name for name, _ in STAGES]
    parser = argparse.ArgumentParser(
        description="Run the AdVisor e-commerce ML pipeline.",
    )

    # Allow resuming from a stage or running one stage alone, but not both at once
    group = parser.add_mutually_exclusive_group()
    group.add_argument(
        "--from-stage",
        choices=stage_names,
        help="Start from this stage and run every stage after it.",
    )
    group.add_argument(
        "--only",
        choices=stage_names,
        help="Run a single stage using existing intermediate files.",
    )
    return parser.parse_args()


def select_stages(
    from_stage: str | None = None,
    only: str | None = None,
) -> list[tuple[str, Callable[[], object]]]:
    """Return the ordered list of stages requested by CLI flags."""
    # Filter down to one stage when --only is passed
    if only is not None:
        return [(name, fn) for name, fn in STAGES if name == only]

    # Slice from the requested starting stage through the end when --from-stage is passed
    if from_stage is not None:
        start_idx = next(i for i, (name, _) in enumerate(STAGES) if name == from_stage)
        return STAGES[start_idx:]

    return STAGES


def run_pipeline(from_stage: str | None = None, only: str | None = None) -> None:
    """Execute the selected pipeline stages sequentially and report timings."""
    selected = select_stages(from_stage=from_stage, only=only)
    pipeline_start = time.perf_counter()

    print(f"[Pipeline] Starting AdVisor pipeline ({len(selected)} stage(s))...")

    # Run each stage in order and print its wall-clock duration
    for idx, (name, stage_fn) in enumerate(selected, start=1):
        print(f"\n--- Stage {idx}/{len(selected)}: {name} ---")
        stage_start = time.perf_counter()
        stage_fn()
        elapsed = time.perf_counter() - stage_start
        print(f"[Pipeline] Finished '{name}' in {elapsed:.2f}s")

    total_elapsed = time.perf_counter() - pipeline_start
    print(f"\n[Pipeline] Completed all requested stages in {total_elapsed:.2f}s")


if __name__ == "__main__":
    args = parse_args()
    run_pipeline(from_stage=args.from_stage, only=args.only)
