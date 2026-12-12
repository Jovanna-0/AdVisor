"use client";

import { useId, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Search,
  Sparkles,
} from "lucide-react";
import { InfoTooltip } from "@/components/InfoTooltip";
import type { AudienceCustomer, CampaignsData } from "@/lib/types";

type AudienceKey = keyof CampaignsData["audiences"];
type SortKey =
  | "propensity_score"
  | "total_views"
  | "avg_item_price"
  | "total_spend"
  | "category_label"
  | "recommended_label";

const AUDIENCE_ORDER: AudienceKey[] = [
  "high_intent_retargeting",
  "vip_loyalty",
  "high_ticket_window_shoppers",
];

const DEFAULT_THRESHOLD: Record<AudienceKey, number> = {
  high_intent_retargeting: 0.7,
  vip_loyalty: 0.5,
  high_ticket_window_shoppers: 0.5,
};

const COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function downloadCsv(filename: string, rows: AudienceCustomer[]) {
  const headers = [
    "user_id",
    "persona",
    "preferred_category",
    "recommended_ad_item",
    "recommendation_type",
    "recommended_lift",
    "total_views",
    "total_sessions",
    "avg_item_price",
    "total_spend",
    "propensity_score",
    "propensity_tier",
  ];
  const csvLines = [
    headers.join(","),
    ...rows.map((r) =>
      [
        r.user_id,
        `"${r.persona}"`,
        r.preferred_category,
        r.recommended_category,
        r.recommendation_type,
        r.recommended_lift !== null ? r.recommended_lift.toFixed(2) : "",
        r.total_views,
        r.total_sessions,
        r.avg_item_price.toFixed(2),
        r.total_spend.toFixed(2),
        r.propensity_score.toFixed(4),
        r.propensity_tier,
      ].join(",")
    ),
  ];
  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function CampaignAudiences({
  audiences,
}: {
  audiences: CampaignsData["audiences"];
}) {
  const captionId = useId();
  const sliderId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [activeKey, setActiveKey] = useState<AudienceKey>("high_intent_retargeting");
  const [minProb, setMinProb] = useState<number>(
    DEFAULT_THRESHOLD.high_intent_retargeting
  );
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("propensity_score");
  const [sortDir, setSortDir] = useState<"ascending" | "descending">("descending");
  const [statusMsg, setStatusMsg] = useState("");

  const activeAudience = audiences[activeKey];

  const selectTab = (key: AudienceKey) => {
    setActiveKey(key);
    setMinProb(DEFAULT_THRESHOLD[key]);
  };

  // Exact full-audience count at the selected 5% threshold cutoff
  const eligibleAtThreshold = useMemo(() => {
    const key = minProb.toFixed(2);
    if (activeAudience.threshold_counts && key in activeAudience.threshold_counts) {
      return activeAudience.threshold_counts[key];
    }
    return activeAudience.audience_size;
  }, [activeAudience, minProb]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const factor = sortDir === "ascending" ? 1 : -1;

    return activeAudience.sample_customers
      .filter((c) => {
        if (c.propensity_score < minProb) return false;
        if (!q) return true;
        return (
          c.user_id.includes(q) ||
          c.category_label.toLowerCase().includes(q) ||
          c.recommended_label.toLowerCase().includes(q) ||
          c.persona.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortKey === "category_label") {
          return factor * COLLATOR.compare(a.category_label, b.category_label);
        }
        if (sortKey === "recommended_label") {
          return factor * COLLATOR.compare(a.recommended_label, b.recommended_label);
        }
        return factor * (a[sortKey] - b[sortKey]);
      });
  }, [activeAudience, minProb, search, sortKey, sortDir]);

  const handleSort = (col: SortKey, label: string) => {
    const nextDir =
      sortKey === col && sortDir === "descending" ? "ascending" : "descending";
    setSortKey(col);
    setSortDir(nextDir);
    setStatusMsg(`Sorted by ${label}, ${nextDir}, ${rows.length} customers`);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, index: number) => {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (index + 1) % AUDIENCE_ORDER.length;
    if (e.key === "ArrowLeft")
      nextIdx = (index - 1 + AUDIENCE_ORDER.length) % AUDIENCE_ORDER.length;
    if (e.key === "Home") nextIdx = 0;
    if (e.key === "End") nextIdx = AUDIENCE_ORDER.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const nextKey = AUDIENCE_ORDER[nextIdx];
      selectTab(nextKey);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const renderSortIcon = (col: SortKey) => {
    if (sortKey !== col) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />;
    }
    return sortDir === "ascending" ? (
      <ArrowUp className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
    );
  };

  const sliderMin = activeKey === "high_intent_retargeting" ? 0.7 : 0.45;

  return (
    <div className="space-y-4">
      {/* Accessible single-row scrollable tablist with underline indicator */}
      <div
        role="tablist"
        aria-label="Campaign audiences"
        className="flex gap-1 overflow-x-auto border-b border-[var(--color-border)]"
      >
        {AUDIENCE_ORDER.map((key, idx) => {
          const item = audiences[key];
          const selected = key === activeKey;
          return (
            <button
              key={key}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`tab-${key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => selectTab(key)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`relative flex shrink-0 cursor-pointer items-center gap-2 px-4 py-3 text-sm font-medium transition-colors ${
                selected
                  ? "text-[var(--color-primary)]"
                  : "text-slate-600 hover:text-slate-950"
              }`}
            >
              <span>{item.title}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono-num text-xs text-slate-700">
                {item.audience_size.toLocaleString()}
              </span>
              {selected && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 border-b-[3px] border-[var(--color-primary)]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Active audience panel */}
      <div role="tabpanel" aria-labelledby={`tab-${activeKey}`} className="space-y-4">
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-1.5">
              <h3 className="text-base font-bold text-[var(--color-heading)]">
                {activeAudience.title}
              </h3>
              <InfoTooltip
                label={activeAudience.title}
                content={activeAudience.goal}
              />
            </div>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `advisor_${activeKey}_p${Math.round(minProb * 100)}.csv`,
                  rows
                )
              }
              disabled={rows.length === 0}
              className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export CSV ({rows.length})</span>
            </button>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-slate-500">
                Eligible at ≥ {Math.round(minProb * 100)}%
              </dt>
              <dd className="font-mono-num text-lg font-bold text-[var(--color-primary)]">
                {eligibleAtThreshold.toLocaleString()}
                <span className="ms-1 text-xs font-normal text-slate-500">
                  / {activeAudience.audience_size.toLocaleString()}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Avg Likelihood</dt>
              <dd className="font-mono-num text-lg font-bold text-emerald-700">
                {(activeAudience.avg_propensity * 100).toFixed(1)}%
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Avg Item Price</dt>
              <dd className="font-mono-num text-lg font-bold text-slate-900">
                ${activeAudience.avg_item_price.toFixed(2)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Top Category</dt>
              <dd className="text-base font-semibold text-[var(--color-heading)]">
                {activeAudience.top_category_label}
              </dd>
            </div>
          </dl>
        </div>

        {/* Search bar + interactive probability threshold slider */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="audience-search" className="sr-only">
              Search customer ID, preferred category, recommended item, or persona
            </label>
            <input
              id="audience-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user ID, category, recommended ad item..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 ps-9 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor={sliderId}
              className="text-xs font-medium text-slate-700 whitespace-nowrap"
            >
              Min Likelihood:{" "}
              <span className="font-mono-num font-bold text-[var(--color-primary)]">
                {Math.round(minProb * 100)}%
              </span>
            </label>
            <input
              id={sliderId}
              type="range"
              min={sliderMin}
              max={0.95}
              step={0.05}
              value={minProb}
              onChange={(e) => setMinProb(Number(e.target.value))}
              className="w-40 accent-[var(--color-primary)] cursor-pointer"
            />
            <span className="font-mono-num text-xs text-slate-500 whitespace-nowrap">
              {rows.length} rows shown
            </span>
          </div>
        </div>

        <p role="status" className="sr-status">
          {statusMsg}
        </p>

        {/* Sortable customer table with automatic Recommended Ad Item column */}
        <div
          tabIndex={0}
          role="region"
          aria-labelledby={captionId}
          className="table-scroll-region max-h-[480px]"
        >
          <table className="min-w-[900px] text-left text-sm">
            <caption id={captionId} className="sr-only">
              {activeAudience.title} sample customer target list with cross-sell recommendations
            </caption>
            <thead>
              <tr className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                <th scope="col" className="px-4 py-3">
                  Customer ID
                </th>
                <th scope="col" className="px-4 py-3">
                  Persona
                </th>
                <th
                  scope="col"
                  aria-sort={sortKey === "category_label" ? sortDir : undefined}
                  className="p-0"
                >
                  <button
                    type="button"
                    aria-description="Sortable"
                    onClick={() => handleSort("category_label", "Preferred Category")}
                    className="inline-flex w-full min-h-10 cursor-pointer items-center gap-1.5 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-700 hover:bg-slate-200/60"
                  >
                    <span>Interested In</span>
                    {renderSortIcon("category_label")}
                  </button>
                </th>
                <th
                  scope="col"
                  aria-sort={sortKey === "recommended_label" ? sortDir : undefined}
                  className="p-0"
                >
                  <button
                    type="button"
                    aria-description="Sortable"
                    onClick={() => handleSort("recommended_label", "Recommended Ad Item")}
                    className="inline-flex w-full min-h-10 cursor-pointer items-center gap-1.5 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-700 hover:bg-slate-200/60"
                  >
                    <span>Recommended Ad Item</span>
                    {renderSortIcon("recommended_label")}
                  </button>
                </th>
                {(
                  [
                    ["total_views", "Views"],
                    ["avg_item_price", "Avg Price"],
                    ["total_spend", "Spend"],
                    ["propensity_score", "Likelihood"],
                  ] as [SortKey, string][]
                ).map(([key, label]) => (
                  <th
                    key={key}
                    scope="col"
                    aria-sort={sortKey === key ? sortDir : undefined}
                    className="p-0 text-right"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort(key, label)}
                      className="inline-flex w-full min-h-10 cursor-pointer items-center justify-end gap-1.5 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-700 hover:bg-slate-200/60"
                    >
                      <span>{label}</span>
                      {renderSortIcon(key)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((c) => (
                <tr
                  key={c.user_id}
                  className="transition-colors hover:bg-blue-50/40"
                >
                  <th
                    scope="row"
                    className="px-4 py-2.5 font-mono-num text-xs font-medium text-slate-800 whitespace-nowrap"
                  >
                    {c.user_id}
                  </th>
                  <td className="px-4 py-2.5 text-xs text-slate-700">
                    {c.persona}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {c.category_label}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    {c.recommendation_type === "cross_sell" ? (
                      <span
                        title={`Association rule cross-sell (${c.recommended_category})`}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900"
                      >
                        <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{c.recommended_label}</span>
                        {c.recommended_lift !== null && (
                          <span className="font-mono-num text-[10px] font-medium text-amber-800">
                            ({c.recommended_lift.toFixed(1)}×)
                          </span>
                        )}
                      </span>
                    ) : (
                      <span
                        title={
                          c.recommendation_type === "retarget_preferred"
                            ? "Direct retargeting on browsed category"
                            : "Top store category fallback"
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-blue-100 bg-blue-50 px-2 py-0.5 text-xs font-medium text-[var(--color-primary)]"
                      >
                        <span>{c.recommended_label}</span>
                        <span className="text-[10px] text-blue-700">
                          (Retarget)
                        </span>
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                    {c.total_views}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                    ${c.avg_item_price.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                    ${c.total_spend.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <div className="hidden sm:block h-2 w-16 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full ${
                            c.propensity_tier === "High"
                              ? "bg-emerald-600"
                              : c.propensity_tier === "Medium"
                                ? "bg-amber-500"
                                : "bg-slate-400"
                          }`}
                          style={{ width: `${Math.round(c.propensity_score * 100)}%` }}
                        />
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-slate-900">
                        {(c.propensity_score * 100).toFixed(1)}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-sm text-slate-500"
                  >
                    No customers meet the ≥ {Math.round(minProb * 100)}% likelihood cutoff and search filter. Lower the slider to broaden the audience.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
