"use client";

import { CampaignAudiences } from "@/components/CampaignAudiences";
import { ClassificationCharts } from "@/components/ClassificationCharts";
import { useDataset } from "@/components/DatasetProvider";

export default function CampaignsPage() {
  const { campaigns: data, datasetId } = useDataset();
  const { propensity_tier_counts, audiences } = data;

  return (
    <div className="space-y-6">
      <header className="border-b border-[var(--color-border)] pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-heading)]">
          Campaign Audiences
        </h1>
        <p className="mt-0.5 text-sm text-[var(--color-muted-foreground)]">
          Filter shoppers most likely to buy and download ready-to-use ad lists
        </p>
      </header>

      {/* Interactive Tabbed Campaign Audience Lists with CSV Export */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[var(--color-heading)]">
          Ready-to-Activate Ad Audiences
        </h2>
        <CampaignAudiences key={datasetId} audiences={audiences} />
      </section>

      {/* Purchase Likelihood breakdown */}
      <section aria-label="Purchase likelihood breakdown">
        <ClassificationCharts tierCounts={propensity_tier_counts} />
      </section>
    </div>
  );
}
