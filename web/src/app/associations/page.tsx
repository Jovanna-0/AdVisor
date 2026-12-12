"use client";

import { CheckCircle2, Clock, GitBranch, Network } from "lucide-react";
import { AssociationGraph } from "@/components/AssociationGraph";
import { useDataset } from "@/components/DatasetProvider";
import { InfoTooltip } from "@/components/InfoTooltip";
import { SortableRulesTable } from "@/components/SortableRulesTable";

export default function AssociationsPage() {
  const { associations: data, datasetId } = useDataset();
  const { benchmark } = data;

  return (
    <div className="space-y-6">
      <header className="border-b border-[var(--color-border)] pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-heading)]">
          Product Associations
        </h1>
        <p className="mt-0.5 text-sm text-[var(--color-muted-foreground)]">
          See which product categories shoppers browse together to plan cross-sell ads
        </p>
      </header>

      {/* Apriori vs FP-Growth Benchmark Strip */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Rules Found
              </p>
              <InfoTooltip
                label="Total Rules Found"
                size="sm"
                content="Number of product pairings strong enough to use for cross-sell ads, built from categories shoppers often view together."
              />
            </div>
            <GitBranch className="h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-slate-900">
            {data.total_rules}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            From {benchmark.frequent_itemsets_count} frequent itemsets
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Apriori Runtime
              </p>
              <InfoTooltip
                label="Apriori Runtime"
                size="sm"
                content="Time taken by the classic Apriori algorithm to find common category pairings by testing combinations step by step."
              />
            </div>
            <Clock className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-slate-900">
            {benchmark.apriori_runtime_ms.toFixed(1)} ms
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Candidate-generation baseline
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                FP-Growth Runtime
              </p>
              <InfoTooltip
                label="FP-Growth Runtime"
                size="sm"
                content="Time taken by FP-Growth, a faster algorithm that uses a compact tree structure to find the same pairings."
              />
            </div>
            <Clock className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-slate-900">
            {benchmark.fpgrowth_runtime_ms.toFixed(1)} ms
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Prefix-tree mining algorithm
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Algorithm Agreement
              </p>
              <InfoTooltip
                label="Algorithm Agreement"
                size="sm"
                content="Checks whether Apriori and FP-Growth found the exact same category combinations, confirming the rules are consistent."
              />
            </div>
            {benchmark.algorithms_match ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <Network className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            )}
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-emerald-700">
            {benchmark.algorithms_match ? "100% Match" : "Mismatch"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data.graph.nodes.length} graph nodes · {data.graph.edges.length} pairwise edges
          </p>
        </div>
      </section>

      {/* Interactive SVG Product Association Graph */}
      <section aria-label="Product association network">
        {data.graph.nodes.length > 0 ? (
          <AssociationGraph
            key={datasetId}
            nodes={data.graph.nodes}
            edges={data.graph.edges}
          />
        ) : (
          <div className="rounded-xl border border-[var(--color-border)] bg-white p-8 text-center text-sm text-slate-500">
            No multi-category pairwise associations met the support/confidence/lift thresholds for this CSV.
          </div>
        )}
      </section>

      {/* Searchable, Sortable Bundle Rules Table */}
      <section className="space-y-3">
        <div className="flex items-center gap-1.5">
          <h2 className="text-base font-bold text-[var(--color-heading)]">
            Top Multi-Item Bundle Rules
          </h2>
        </div>
        <SortableRulesTable key={datasetId} rules={data.top_rules} />
      </section>
    </div>
  );
}
