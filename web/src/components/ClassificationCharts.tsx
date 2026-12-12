"use client";

import type { CampaignsData } from "@/lib/types";

export function ClassificationCharts({
  tierCounts,
}: {
  tierCounts: CampaignsData["propensity_tier_counts"];
}) {
  const totalTiers = Math.max(
    1,
    tierCounts.High + tierCounts.Medium + tierCounts.Low
  );
  const tierItems = [
    {
      name: "High",
      range: "70% or higher",
      count: tierCounts.High,
      pct: (tierCounts.High / totalTiers) * 100,
      barClass: "bg-emerald-600",
      dotClass: "bg-emerald-600",
      badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    },
    {
      name: "Medium",
      range: "45% – 69%",
      count: tierCounts.Medium,
      pct: (tierCounts.Medium / totalTiers) * 100,
      barClass: "bg-amber-500",
      dotClass: "bg-amber-500",
      badgeClass: "bg-amber-50 text-amber-900 border-amber-200",
    },
    {
      name: "Low",
      range: "Under 45%",
      count: tierCounts.Low,
      pct: (tierCounts.Low / totalTiers) * 100,
      barClass: "bg-slate-400",
      dotClass: "bg-slate-400",
      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    },
  ];

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[var(--color-heading)]">
          Purchase Likelihood
        </h2>
        <span className="font-mono-num text-xs text-slate-500">
          {totalTiers.toLocaleString()} shoppers scored
        </span>
      </div>

      <div
        className="mt-4 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100"
        role="img"
        aria-label={`Purchase likelihood breakdown: ${tierItems
          .map((t) => `${t.name} ${t.pct.toFixed(1)}%`)
          .join(", ")}`}
      >
        {tierItems.map((tier) => (
          <div
            key={tier.name}
            className={tier.barClass}
            style={{ width: `${tier.pct}%` }}
            title={`${tier.name} (${tier.range}): ${tier.count.toLocaleString()} (${tier.pct.toFixed(1)}%)`}
          />
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {tierItems.map((tier) => (
          <div
            key={tier.name}
            className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${tier.dotClass}`}
                  aria-hidden="true"
                />
                <span className="text-xs font-bold text-slate-900">
                  {tier.name}
                </span>
                <span className="text-[11px] text-slate-500">
                  ({tier.range})
                </span>
              </div>
              <span className="font-mono-num text-xs font-semibold text-[var(--color-primary)]">
                {tier.pct.toFixed(1)}%
              </span>
            </div>
            <p className="mt-2 font-mono-num text-lg font-bold text-slate-900">
              {tier.count.toLocaleString()}
              <span className="ms-1 text-[11px] font-normal text-slate-500">
                shoppers
              </span>
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
