"use client";

import { CheckCircle2, Layers, Sparkles } from "lucide-react";
import { useDataset } from "@/components/DatasetProvider";
import { InfoTooltip } from "@/components/InfoTooltip";
import { PcaScatterPlot } from "@/components/PcaScatterPlot";

const PERSONA_ACCENT: Record<number, string> = {
  0: "border-t-[#1E40AF]",
  1: "border-t-slate-500",
  2: "border-t-emerald-600",
  3: "border-t-amber-600",
};

export default function PersonasPage() {
  const { clusters: data, datasetId } = useDataset();
  const delta = data.kmeans_silhouette - data.agglomerative_silhouette;

  return (
    <div className="space-y-6">
      <header className="border-b border-[var(--color-border)] pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-heading)]">
          Customer Personas
        </h1>
        <p className="mt-0.5 text-sm text-[var(--color-muted-foreground)]">
          Compare how each customer group shops and see which ad strategy fits them best
        </p>
      </header>

      {/* Clustering benchmark strip */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                K-Means Score
              </p>
              <InfoTooltip
                label="K-Means Score"
                size="sm"
                content="Measures how clearly K-Means separates customers into groups. Scores range from -1 to 1, and higher means more distinct groups."
              />
            </div>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-[var(--color-heading)]">
            {data.kmeans_silhouette.toFixed(4)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Silhouette Score (k = {data.n_clusters})
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Agglomerative Baseline
              </p>
              <InfoTooltip
                label="Agglomerative Baseline"
                size="sm"
                content="Score from a second grouping method (Agglomerative Clustering) tested on the same customer sample as a comparison."
              />
            </div>
            <Layers className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-slate-800">
            {data.agglomerative_silhouette.toFixed(4)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Evaluated on identical {data.evaluation_sample_size.toLocaleString()} sample
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Silhouette Difference
              </p>
              <InfoTooltip
                label="Silhouette Difference"
                size="sm"
                content="How far ahead K-Means is over the comparison model. A positive number means K-Means formed cleaner groups."
              />
            </div>
            <Sparkles className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          </div>
          <p
            className={`mt-2 font-mono-num text-2xl font-bold ${
              delta >= 0 ? "text-emerald-700" : "text-amber-700"
            }`}
          >
            {delta >= 0 ? "+" : ""}
            {delta.toFixed(4)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {delta >= 0
              ? "K-Means leads Agglomerative"
              : "Agglomerative leads on sample"}
          </p>
        </div>
      </section>

      {/* Persona Cards */}
      <section aria-label="Customer personas" className="grid gap-4 md:grid-cols-2">
        {data.personas.map((p, idx) => (
          <article
            key={p.cluster}
            className={`rounded-xl border border-[var(--color-border)] border-t-4 bg-white p-5 ${
              PERSONA_ACCENT[p.cluster] ?? "border-t-blue-700"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono-num text-xs font-semibold text-slate-500">
                  Cluster {idx + 1}
                </span>
                <h2 className="text-lg font-bold text-[var(--color-heading)]">
                  {p.name}
                </h2>
              </div>
              <div className="text-right">
                <p className="font-mono-num text-base font-bold text-slate-900">
                  {p.customer_count.toLocaleString()}
                </p>
                <p className="font-mono-num text-xs text-slate-500">
                  {p.customer_share_pct}% share
                </p>
              </div>
            </div>

            <p className="mt-2 text-xs text-slate-600">{p.description}</p>

            <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center">
              <div>
                <dt className="text-[11px] text-slate-500">Avg Spend</dt>
                <dd className="font-mono-num text-sm font-bold text-slate-900">
                  ${p.avg_spend.toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Avg Views</dt>
                <dd className="font-mono-num text-sm font-bold text-slate-900">
                  {p.avg_views.toFixed(1)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Item Price</dt>
                <dd className="font-mono-num text-sm font-bold text-slate-900">
                  ${p.avg_item_price.toFixed(0)}
                </dd>
              </div>
            </dl>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {p.top_categories.map((cat) => (
                <span
                  key={cat.category}
                  className="rounded-md border border-blue-100 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-[var(--color-primary)]"
                >
                  {cat.label} ({cat.count.toLocaleString()})
                </span>
              ))}
            </div>

            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                Recommended Ad Strategy
              </p>
              <p className="mt-0.5 text-xs text-slate-700">
                {p.recommended_action}
              </p>
            </div>
          </article>
        ))}
      </section>

      {/* 2D PCA Scatter Plot (Canvas) */}
      <section className="rounded-xl border border-[var(--color-border)] bg-white p-5">
        <div className="mb-4 flex items-center gap-1.5">
          <h2 className="text-base font-bold text-[var(--color-heading)]">
            2D PCA Cluster Projection
          </h2>
        </div>
        <PcaScatterPlot
          key={datasetId}
          points={data.pca_sample}
          personas={data.personas}
        />
      </section>

      {/* Accessible comparison table */}
      <section className="space-y-2">
        <h2 className="text-base font-bold text-[var(--color-heading)]">
          Cluster Metric Comparison
        </h2>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="cluster-table-caption"
          className="table-scroll-region"
        >
          <table className="min-w-[640px] text-left text-sm">
            <caption id="cluster-table-caption" className="sr-only">
              Unscaled customer averages per K-Means cluster
            </caption>
            <thead>
              <tr className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                <th scope="col" className="px-4 py-3">Persona</th>
                <th scope="col" className="px-4 py-3 text-right">Customers</th>
                <th scope="col" className="px-4 py-3 text-right">Avg Views</th>
                <th scope="col" className="px-4 py-3 text-right">Avg Carts</th>
                <th scope="col" className="px-4 py-3 text-right">Avg Purchases</th>
                <th scope="col" className="px-4 py-3 text-right">Avg Spend</th>
                <th scope="col" className="px-4 py-3 text-right">Avg Item Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.personas.map((p) => (
                <tr key={p.cluster} className="hover:bg-blue-50/40">
                  <th scope="row" className="px-4 py-3 font-semibold text-slate-900">
                    {p.name}
                  </th>
                  <td className="px-4 py-3 text-right font-mono-num">
                    {p.customer_count.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num">
                    {p.avg_views.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num">
                    {p.avg_carts.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num">
                    {p.avg_purchases.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num font-semibold text-slate-900">
                    ${p.avg_spend.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num">
                    ${p.avg_item_price.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
