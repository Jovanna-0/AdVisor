"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Crosshair,
  DollarSign,
  GitBranch,
  ShoppingBag,
  Upload,
  Users,
} from "lucide-react";
import { AdVisorLogo } from "@/components/AdVisorLogo";
import { useDataset } from "@/components/DatasetProvider";
import { TopCategoriesChart } from "@/components/OverviewCharts";
import { InfoTooltip } from "@/components/InfoTooltip";

const CLUSTER_BAR_COLORS: Record<number, { bar: string; dot: string }> = {
  0: { bar: "bg-[#1E40AF]", dot: "bg-[#1E40AF]" },
  1: { bar: "bg-slate-500", dot: "bg-slate-500" },
  2: { bar: "bg-emerald-600", dot: "bg-emerald-600" },
  3: { bar: "bg-amber-500", dot: "bg-amber-500" },
};

export default function OverviewPage() {
  const { overview, clusters, campaigns, openUploadModal } = useDataset();
  const { kpis, model_highlights, top_categories } = overview;

  const revenueDisplay =
    kpis.total_revenue >= 1_000_000
      ? `$${(kpis.total_revenue / 1_000_000).toFixed(2)}M`
      : kpis.total_revenue >= 1_000
        ? `$${(kpis.total_revenue / 1_000).toFixed(1)}K`
        : `$${kpis.total_revenue.toFixed(2)}`;

  const kpiCards = [
    {
      label: "Total Customers",
      value: kpis.total_customers.toLocaleString(),
      sub: `${kpis.total_events.toLocaleString()} cleaned events`,
      icon: Users,
      tone: "text-[var(--color-primary)] bg-blue-50",
    },
    {
      label: "Total Revenue",
      value: revenueDisplay,
      sub: `${kpis.total_purchases.toLocaleString()} purchases`,
      icon: DollarSign,
      tone: "text-emerald-700 bg-emerald-50",
    },
    {
      label: "Buyer Rate",
      value: `${kpis.buyer_conversion_rate_pct.toFixed(2)}%`,
      sub: "Customers with ≥ 1 purchase",
      icon: ShoppingBag,
      tone: "text-blue-700 bg-sky-50",
    },
    {
      label: "Likely Buyers",
      value: kpis.high_intent_retargeting_count.toLocaleString(),
      sub: "View-only users (≥70% intent)",
      icon: Crosshair,
      tone: "text-amber-800 bg-amber-50",
    },
  ];

  const moduleLinks = [
    {
      href: "/personas",
      title: "Customer Personas",
      metric: `${model_highlights.n_clusters} Segments`,
      detail: "Compare how each customer group shops and see which ad strategy fits them best.",
      icon: Users,
    },
    {
      href: "/associations",
      title: "Product Associations",
      metric: `${model_highlights.association_rules_count} Rules`,
      detail: "See which product categories shoppers browse together to plan cross-sell ads.",
      icon: GitBranch,
    },
    {
      href: "/campaigns",
      title: "Campaign Audiences",
      metric: `${Object.keys(campaigns.audiences).length} Audiences`,
      detail: "Filter shoppers most likely to buy and download ready-to-use ad lists.",
      icon: Activity,
    },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 border-b border-[var(--color-border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <AdVisorLogo size={42} className="shrink-0" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-heading)]">
              AdVisor
            </h1>
            <p className="mt-0.5 text-sm font-medium text-[var(--color-muted-foreground)]">
              Clear Vision for Precise Advertising
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openUploadModal}
          className="inline-flex shrink-0 cursor-pointer items-center gap-2 self-start rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[var(--color-primary)] transition-colors hover:bg-blue-100 sm:self-auto"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Run on Your CSV</span>
        </button>
      </header>

      {/* Primary KPI strip */}
      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map(({ label, value, sub, icon: Icon, tone }) => (
          <div
            key={label}
            className="rounded-xl border border-[var(--color-border)] bg-white p-4 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {label}
              </p>
              <span className={`rounded-lg p-2 ${tone}`}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 font-mono-num text-2xl font-bold text-slate-900">
              {value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{sub}</p>
          </div>
        ))}
      </section>

      {/* High-level breakdown of the 4 customer clusters */}
      <section
        aria-label="Customer cluster breakdown"
        className="rounded-xl border border-[var(--color-border)] bg-white p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-bold text-[var(--color-heading)]">
              Customer Groups ({clusters.n_clusters})
            </h2>
            <InfoTooltip
              label="Customer Groups"
              content={
                <>
                  Customers grouped by their browsing and buying habits using
                  K-Means (Silhouette score:{" "}
                  <span className="font-mono-num font-semibold text-slate-800">
                    {clusters.kmeans_silhouette.toFixed(4)}
                  </span>
                  ).
                </>
              }
            />
          </div>
          <Link
            href="/personas"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] hover:underline"
          >
            <span>See customer personas</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Proportional segmented bar */}
        <div
          className="mt-4 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100"
          role="img"
          aria-label={`Customer share across ${clusters.personas.length} segments: ${clusters.personas
            .map((p) => `${p.name} ${p.customer_share_pct}%`)
            .join(", ")}`}
        >
          {clusters.personas.map((p) => {
            const colors = CLUSTER_BAR_COLORS[p.cluster] ?? CLUSTER_BAR_COLORS[0];
            return (
              <div
                key={p.cluster}
                className={`${colors.bar} transition-all`}
                style={{ width: `${Math.max(2, p.customer_share_pct)}%` }}
                title={`${p.name}: ${p.customer_count.toLocaleString()} (${p.customer_share_pct}%)`}
              />
            );
          })}
        </div>

        {/* 4 compact cluster summary cards */}
        <div className="segment-cards-grid mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {clusters.personas.map((p) => {
            const colors = CLUSTER_BAR_COLORS[p.cluster] ?? CLUSTER_BAR_COLORS[0];
            return (
              <div
                key={p.cluster}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${colors.dot}`}
                      aria-hidden="true"
                    />
                    <p className="truncate text-xs font-bold text-slate-900">
                      {p.name}
                    </p>
                    <InfoTooltip
                      label={p.name}
                      content={p.description}
                      showTitle
                      size="sm"
                    />
                  </div>
                  <span className="shrink-0 font-mono-num text-xs font-semibold text-[var(--color-primary)]">
                    {p.customer_share_pct}%
                  </span>
                </div>

                <p className="mt-2 font-mono-num text-lg font-bold text-slate-900">
                  {p.customer_count.toLocaleString()}
                  <span className="ms-1 text-[11px] font-normal text-slate-500">
                    customers
                  </span>
                </p>

                <div className="mt-2 flex items-center justify-between border-t border-slate-200/80 pt-2 text-[11px] text-slate-600">
                  <span>
                    Avg spend:{" "}
                    <strong className="font-mono-num text-slate-900">
                      ${p.avg_spend.toFixed(0)}
                    </strong>
                  </span>
                  <span>
                    Avg item:{" "}
                    <strong className="font-mono-num text-slate-900">
                      ${p.avg_item_price.toFixed(0)}
                    </strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Model summary cards linking directly to each analysis page */}
      <section aria-label="ML pipeline views" className="grid gap-4 md:grid-cols-3">
        {moduleLinks.map(({ href, title, metric, detail, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex flex-col justify-between rounded-xl border border-[var(--color-border)] bg-white p-5 transition-colors duration-150 hover:border-blue-400 hover:bg-blue-50/20"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-[var(--color-primary)]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono-num text-xs font-semibold text-slate-800">
                  {metric}
                </span>
              </div>
              <h2 className="mt-3 text-base font-bold text-[var(--color-heading)]">
                {title}
              </h2>
              <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                {detail}
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)] group-hover:underline">
              <span>Explore</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </Link>
        ))}
      </section>

      {/* Top product categories bar chart */}
      <section className="rounded-xl border border-[var(--color-border)] bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-bold text-[var(--color-heading)]">
              Top Preferred Product Categories
            </h2>
            <InfoTooltip
              label="Top Preferred Product Categories"
              content="Ranks categories by how many customers browse or buy from them most often."
            />
          </div>
          <span className="font-mono-num text-xs text-slate-500">
            Top {top_categories.length} known categories
          </span>
        </div>
        {top_categories.length > 0 ? (
          <TopCategoriesChart data={top_categories} />
        ) : (
          <p className="py-10 text-center text-sm text-slate-500">
            No named product categories found in this dataset.
          </p>
        )}
      </section>
    </div>
  );
}
