/**
 * End-to-end client-side AdVisor ML pipeline (Stages 1-6).
 * Mirrors ml_pipeline/src/ in TypeScript so users can analyze custom CSV files
 * directly inside a Web Worker with zero Vercel payload or timeout limits.
 */

import type {
  AssociationsData,
  AudienceCustomer,
  CampaignAudience,
  CampaignsData,
  ClusterPersona,
  ClustersData,
  OverviewData,
} from "../types";
import {
  buildAssociationRules,
  computePca2D,
  computeSilhouetteScore,
  createRng,
  runAgglomerativeWard,
  runApriori,
  runFPGrowth,
  runKMeans,
  sampleWithoutReplacement,
  trainAndEvaluateRandomForest,
} from "./algorithms";

export interface PipelineBundle {
  overview: OverviewData;
  clusters: ClustersData;
  associations: AssociationsData;
  campaigns: CampaignsData;
  meta: {
    filename: string;
    rawRows: number;
    cleanedRows: number;
    customers: number;
    runtimeMs: number;
  };
}

export type ProgressCallback = (
  stage: number,
  percent: number,
  message: string
) => void;

interface CustomerRecord {
  user_id: string;
  total_views: number;
  total_carts: number;
  total_purchases: number;
  total_events: number;
  total_sessions: number;
  avg_item_price: number;
  total_spend: number;
  preferred_category: string;
}

const COLUMN_ALIASES: Record<string, string[]> = {
  event_time: ["event_time", "timestamp", "time", "date", "created_at"],
  event_type: ["event_type", "event", "action", "type"],
  product_id: ["product_id", "item_id", "sku", "product"],
  category_code: ["category_code", "category", "product_category", "cat"],
  price: ["price", "amount", "item_price", "unit_price"],
  user_id: ["user_id", "customer_id", "visitor_id", "uid", "user"],
  user_session: ["user_session", "session_id", "session", "visit_id"],
};

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function formatCategoryLabel(categoryCode: string): string {
  const leaf = categoryCode.split(".").pop()?.replace(/_/g, " ").trim() ?? "";
  if (!leaf) return "Unknown";
  return leaf.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function assignPersonaMetadata(
  profiles: { cluster: number; avg_spend: number; avg_item_price: number }[]
): Map<number, { name: string; description: string; recommended_action: string }> {
  const ranked = [...profiles].sort((a, b) => b.avg_spend - a.avg_spend);
  const meta = new Map<
    number,
    { name: string; description: string; recommended_action: string }
  >();

  if (ranked.length >= 1) {
    meta.set(ranked[0].cluster, {
      name: "Top Spenders",
      description:
        "Repeat buyers who spend the most and regularly buy multiple items.",
      recommended_action:
        "Reward them with loyalty perks or early access to new products, and suggest matching accessories.",
    });
  }
  if (ranked.length >= 2) {
    meta.set(ranked[1].cluster, {
      name: "Quick Buyers",
      description:
        "Shoppers who know what they want and buy quickly after viewing only a few items.",
      recommended_action:
        "Show matching add-ons right after checkout and send simple reorder reminders.",
    });
  }

  const remaining = ranked
    .slice(2)
    .sort((a, b) => b.avg_item_price - a.avg_item_price);

  if (remaining.length >= 1) {
    meta.set(remaining[0].cluster, {
      name: "Premium Browsers",
      description:
        "Shoppers looking at expensive items who haven't bought anything yet.",
      recommended_action:
        "Follow up on the items they viewed with price-drop alerts or installment payment options.",
    });
  }

  remaining.slice(1).forEach((p, idx) => {
    const suffix = idx === 0 ? "" : ` (${idx + 1})`;
    meta.set(p.cluster, {
      name: `Casual Browsers${suffix}`,
      description:
        "Casual shoppers who look at lower-priced items and rarely add anything to their cart.",
      recommended_action:
        "Run low-cost ads highlighting starter deals or free shipping to encourage a first order.",
    });
  });

  return meta;
}

export async function runBrowserPipeline(
  file: File,
  onProgress: ProgressCallback
): Promise<PipelineBundle> {
  const startTime = performance.now();

  // ==========================================================================
  // STAGE 1: Streaming CSV Parsing & Preprocessing
  // ==========================================================================
  onProgress(1, 5, "Streaming and cleaning CSV events...");

  const userAgg = new Map<
    string,
    {
      views: number;
      carts: number;
      purchases: number;
      events: number;
      priceSum: number;
      spend: number;
      sessions: Set<string>;
      catCounts: Map<string, number>;
    }
  >();
  const sessionCategories = new Map<string, Set<string>>();

  // Resolve header column positions on line 0
  let colMap: Record<string, number> | null = null;
  let rawRows = 0;
  let validEventRows = 0;
  let leftover = "";
  let bytesRead = 0;
  const totalBytes = Math.max(1, file.size);

  const processLine = (rawLine: string) => {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (!line.trim()) return;

    const cols = parseCsvLine(line);
    if (!colMap) {
      const lowerHeaders = cols.map((h) => h.trim().toLowerCase());
      const resolved: Record<string, number> = {};
      for (const [canonical, aliases] of Object.entries(COLUMN_ALIASES)) {
        const idx = lowerHeaders.findIndex((h) => aliases.includes(h));
        if (idx !== -1) resolved[canonical] = idx;
      }

      const required = ["user_id", "event_type", "price"];
      const missing = required.filter((k) => resolved[k] === undefined);
      if (missing.length > 0) {
        throw new Error(
          `CSV is missing required column(s): ${missing.join(", ")}. Expected Kaggle eCommerce schema (event_time, event_type, product_id, category_code, price, user_id, user_session).`
        );
      }
      colMap = resolved;
      return;
    }

    rawRows++;
    const userId = (cols[colMap.user_id] ?? "").trim();
    const eventType = (cols[colMap.event_type] ?? "").trim().toLowerCase();
    const price = Number(cols[colMap.price]);
    const session =
      colMap.user_session !== undefined
        ? (cols[colMap.user_session] ?? "").trim()
        : `${userId}_s1`;
    const productId =
      colMap.product_id !== undefined
        ? (cols[colMap.product_id] ?? "").trim()
        : "p";
    const categoryRaw =
      colMap.category_code !== undefined
        ? (cols[colMap.category_code] ?? "").trim().toLowerCase()
        : "";
    const category = categoryRaw || "unknown";

    if (
      !userId ||
      !session ||
      !productId ||
      !Number.isFinite(price) ||
      price < 0 ||
      (eventType !== "view" && eventType !== "cart" && eventType !== "purchase")
    ) {
      return;
    }

    validEventRows++;
    let rec = userAgg.get(userId);
    if (!rec) {
      rec = {
        views: 0,
        carts: 0,
        purchases: 0,
        events: 0,
        priceSum: 0,
        spend: 0,
        sessions: new Set(),
        catCounts: new Map(),
      };
      userAgg.set(userId, rec);
    }

    rec.events++;
    rec.priceSum += price;
    rec.sessions.add(session);
    if (eventType === "view") rec.views++;
    else if (eventType === "cart") rec.carts++;
    else if (eventType === "purchase") {
      rec.purchases++;
      rec.spend += price;
    }

    if (category !== "unknown") {
      rec.catCounts.set(category, (rec.catCounts.get(category) ?? 0) + 1);
      let sCats = sessionCategories.get(session);
      if (!sCats) {
        sCats = new Set();
        sessionCategories.set(session, sCats);
      }
      sCats.add(category);
    }
  };

  // Stream file in chunks so 50MB+ CSVs parse smoothly without memory spikes
  const reader = file.stream().getReader();
  const decoder = new TextDecoder("utf-8");
  let lastProgress = 5;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytesRead += value.byteLength;
    const chunk = leftover + decoder.decode(value, { stream: true });
    const lines = chunk.split("\n");
    leftover = lines.pop() ?? "";
    for (let i = 0; i < lines.length; i++) processLine(lines[i]);

    const pct = Math.min(28, 5 + Math.round((bytesRead / totalBytes) * 23));
    if (pct >= lastProgress + 4) {
      lastProgress = pct;
      onProgress(
        1,
        pct,
        `Parsed ${rawRows.toLocaleString()} raw rows (${userAgg.size.toLocaleString()} users)...`
      );
    }
  }
  if (leftover.trim()) processLine(leftover);

  if (validEventRows === 0) {
    throw new Error(
      "No valid view, cart, or purchase events were found in the uploaded CSV."
    );
  }

  // Filter noise users (2..1000 events), falling back to >=1 on tiny sample files
  let minEvents = 2;
  const maxEvents = 1000;
  let eligibleCount = 0;
  for (const r of userAgg.values()) {
    if (r.events >= minEvents && r.events <= maxEvents) eligibleCount++;
  }
  if (eligibleCount < 16) minEvents = 1;

  const customers: CustomerRecord[] = [];
  let cleanedRows = 0;
  const validSessions = new Set<string>();

  for (const [userId, r] of userAgg.entries()) {
    if (r.events < minEvents || r.events > maxEvents) continue;
    cleanedRows += r.events;
    for (const s of r.sessions) validSessions.add(s);

    let prefCat = "unknown";
    let bestCount = 0;
    for (const [cat, cnt] of r.catCounts.entries()) {
      if (cnt > bestCount || (cnt === bestCount && cat < prefCat)) {
        bestCount = cnt;
        prefCat = cat;
      }
    }

    customers.push({
      user_id: userId,
      total_views: r.views,
      total_carts: r.carts,
      total_purchases: r.purchases,
      total_events: r.events,
      total_sessions: r.sessions.size,
      avg_item_price: r.priceSum / r.events,
      total_spend: r.spend,
      preferred_category: prefCat,
    });
  }

  if (customers.length < 8) {
    throw new Error(
      `Only ${customers.length} valid customers remained after cleaning. Upload a CSV with at least 8 unique customers.`
    );
  }

  // ==========================================================================
  // STAGE 2: Feature Transformation (log1p + Z-score + One-Hot + Baskets)
  // ==========================================================================
  onProgress(2, 34, `Transforming features for ${customers.length.toLocaleString()} customers...`);

  const nCust = customers.length;
  const catFreq = new Map<string, number>();
  for (const c of customers) {
    catFreq.set(c.preferred_category, (catFreq.get(c.preferred_category) ?? 0) + 1);
  }

  const keptCats = Array.from(catFreq.entries())
    .filter(([, cnt]) => cnt / nCust > 0.03)
    .map(([cat]) => cat)
    .sort();
  const keptSet = new Set(keptCats);
  const groupedCats = customers.map((c) =>
    keptSet.has(c.preferred_category) ? c.preferred_category : "other"
  );
  const dummyNames = Array.from(new Set(groupedCats)).sort();
  const dummyIndex = new Map<string, number>();
  dummyNames.forEach((name, idx) => dummyIndex.set(name, idx));

  const nNum = 6;
  const nClusterCols = nNum + dummyNames.length;
  const XCluster = new Float64Array(nCust * nClusterCols);

  const colMeans = new Float64Array(nNum);
  const colStds = new Float64Array(nNum);

  for (let i = 0; i < nCust; i++) {
    const c = customers[i];
    const off = i * nClusterCols;
    XCluster[off + 0] = Math.log1p(c.total_views);
    XCluster[off + 1] = Math.log1p(c.total_carts);
    XCluster[off + 2] = Math.log1p(c.total_purchases);
    XCluster[off + 3] = Math.log1p(c.total_sessions);
    XCluster[off + 4] = Math.log1p(c.avg_item_price);
    XCluster[off + 5] = Math.log1p(c.total_spend);
    for (let j = 0; j < nNum; j++) colMeans[j] += XCluster[off + j];
  }
  for (let j = 0; j < nNum; j++) colMeans[j] /= nCust;

  for (let i = 0; i < nCust; i++) {
    const off = i * nClusterCols;
    for (let j = 0; j < nNum; j++) {
      const diff = XCluster[off + j] - colMeans[j];
      colStds[j] += diff * diff;
    }
  }
  for (let j = 0; j < nNum; j++) {
    colStds[j] = Math.sqrt(colStds[j] / nCust) || 1;
  }

  for (let i = 0; i < nCust; i++) {
    const off = i * nClusterCols;
    for (let j = 0; j < nNum; j++) {
      XCluster[off + j] = (XCluster[off + j] - colMeans[j]) / colStds[j];
    }
    const dIdx = dummyIndex.get(groupedCats[i])!;
    XCluster[off + nNum + dIdx] = 1;
  }

  // ==========================================================================
  // STAGE 3: K-Means++, Ward Agglomerative Clustering, Silhouette, 2D PCA
  // ==========================================================================
  onProgress(3, 48, "Running K-Means, Agglomerative Clustering, and 2D PCA...");

  const kClusters = Math.min(4, Math.max(2, Math.floor(nCust / 4)));
  const kmeansLabels = runKMeans(XCluster, nCust, nClusterCols, kClusters, 42);

  // Shared RAM-safe evaluation sample (500 rows keeps Ward + Silhouette fast in browser)
  const evalRng = createRng(42);
  const evalIdx = sampleWithoutReplacement(nCust, Math.min(500, nCust), evalRng);
  const kmeansSampleLabels = new Int32Array(evalIdx.length);
  for (let i = 0; i < evalIdx.length; i++) {
    kmeansSampleLabels[i] = kmeansLabels[evalIdx[i]];
  }
  const kmeansSil = computeSilhouetteScore(
    XCluster,
    evalIdx,
    kmeansSampleLabels,
    nClusterCols
  );

  const aggLabels = runAgglomerativeWard(XCluster, evalIdx, nClusterCols, kClusters);
  const aggSil = computeSilhouetteScore(XCluster, evalIdx, aggLabels, nClusterCols);

  const pcaCoords = computePca2D(XCluster, nCust, nClusterCols);

  // Build cluster profiles
  const clusterStats = Array.from({ length: kClusters }, (_, c) => ({
    cluster: c,
    count: 0,
    views: 0,
    carts: 0,
    purchases: 0,
    spend: 0,
    price: 0,
    catCounts: new Map<string, number>(),
    memberIndices: [] as number[],
  }));

  for (let i = 0; i < nCust; i++) {
    const c = kmeansLabels[i];
    const st = clusterStats[c];
    const cust = customers[i];
    st.count++;
    st.views += cust.total_views;
    st.carts += cust.total_carts;
    st.purchases += cust.total_purchases;
    st.spend += cust.total_spend;
    st.price += cust.avg_item_price;
    st.memberIndices.push(i);
    if (cust.preferred_category !== "unknown") {
      st.catCounts.set(
        cust.preferred_category,
        (st.catCounts.get(cust.preferred_category) ?? 0) + 1
      );
    }
  }

  const rawProfiles = clusterStats
    .filter((s) => s.count > 0)
    .map((s) => ({
      cluster: s.cluster,
      customer_count: s.count,
      avg_views: Number((s.views / s.count).toFixed(2)),
      avg_carts: Number((s.carts / s.count).toFixed(2)),
      avg_purchases: Number((s.purchases / s.count).toFixed(2)),
      avg_spend: Number((s.spend / s.count).toFixed(2)),
      avg_item_price: Number((s.price / s.count).toFixed(2)),
      catCounts: s.catCounts,
      memberIndices: s.memberIndices,
    }));

  const personaMeta = assignPersonaMetadata(rawProfiles);

  const personas: ClusterPersona[] = rawProfiles.map((p) => {
    const meta = personaMeta.get(p.cluster) ?? {
      name: `Cluster ${p.cluster}`,
      description: "Customer segment discovered by K-Means.",
      recommended_action: "Tailor campaign messaging to this group's top categories.",
    };
    const topCategories = Array.from(p.catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([category, count]) => ({
        category,
        label: formatCategoryLabel(category),
        count,
      }));

    return {
      cluster: p.cluster,
      name: meta.name,
      description: meta.description,
      recommended_action: meta.recommended_action,
      customer_count: p.customer_count,
      customer_share_pct: Number(((p.customer_count / nCust) * 100).toFixed(2)),
      avg_views: p.avg_views,
      avg_carts: p.avg_carts,
      avg_purchases: p.avg_purchases,
      avg_spend: p.avg_spend,
      avg_item_price: p.avg_item_price,
      top_categories: topCategories,
    };
  });

  const personaOrder: Record<string, number> = {
    "Casual Browsers": 0,
    "Premium Browsers": 1,
    "Quick Buyers": 2,
    "Top Spenders": 3,
  };
  personas.sort(
    (a, b) =>
      (personaOrder[a.name] ?? 99) - (personaOrder[b.name] ?? 99) ||
      a.cluster - b.cluster
  );

  // Stratified 2D PCA sample (up to 2,000 points)
  const pcaRng = createRng(42);
  const targetPerCluster = Math.max(1, Math.floor(2000 / Math.max(1, rawProfiles.length)));
  const pcaSample = [];
  for (const p of rawProfiles) {
    const members = p.memberIndices;
    const picked = sampleWithoutReplacement(
      members.length,
      Math.min(members.length, targetPerCluster),
      pcaRng
    );
    for (let i = 0; i < picked.length; i++) {
      const custIdx = members[picked[i]];
      const cust = customers[custIdx];
      pcaSample.push({
        user_id: cust.user_id,
        cluster: p.cluster,
        x: Number(pcaCoords[custIdx * 2].toFixed(4)),
        y: Number(pcaCoords[custIdx * 2 + 1].toFixed(4)),
        views: cust.total_views,
        spend: Number(cust.total_spend.toFixed(2)),
      });
    }
  }

  // ==========================================================================
  // STAGE 4: Apriori & FP-Growth Market Basket Mining
  // ==========================================================================
  onProgress(4, 65, "Mining product association rules (Apriori & FP-Growth)...");

  const catToId = new Map<string, number>();
  const idToCat: string[] = [];
  const transactions: number[][] = [];

  for (const [sess, cats] of sessionCategories.entries()) {
    if (!validSessions.has(sess) || cats.size < 2) continue;
    const tx: number[] = [];
    for (const cat of cats) {
      let id = catToId.get(cat);
      if (id === undefined) {
        id = idToCat.length;
        catToId.set(cat, id);
        idToCat.push(cat);
      }
      tx.push(id);
    }
    tx.sort((a, b) => a - b);
    transactions.push(tx);
  }

  const minSupport = 0.02;
  const minConfidence = 0.25;
  const minLift = 1.2;

  const tAp0 = performance.now();
  const apItemsets = runApriori(transactions, minSupport);
  const apMs = performance.now() - tAp0;

  const tFp0 = performance.now();
  const fpItemsets = runFPGrowth(transactions, minSupport);
  const fpMs = performance.now() - tFp0;

  let exactMatch = apItemsets.size === fpItemsets.size;
  if (exactMatch) {
    for (const k of apItemsets.keys()) {
      if (!fpItemsets.has(k)) {
        exactMatch = false;
        break;
      }
    }
  }

  const allRules = buildAssociationRules(
    fpItemsets,
    idToCat,
    minConfidence,
    minLift
  );
  const pairwiseEdges = allRules
    .filter((r) => r.antecedent_len === 1 && r.consequent_len === 1)
    .slice(0, 50)
    .map((r) => ({
      source: r.antecedents[0],
      target: r.consequents[0],
      support: r.support,
      confidence: r.confidence,
      lift: r.lift,
    }));

  const degreeMap = new Map<string, number>();
  for (const e of pairwiseEdges) {
    degreeMap.set(e.source, (degreeMap.get(e.source) ?? 0) + 1);
    degreeMap.set(e.target, (degreeMap.get(e.target) ?? 0) + 1);
  }
  const graphNodes = Array.from(degreeMap.entries())
    .map(([id, degree]) => ({
      id,
      label: formatCategoryLabel(id),
      group: id.split(".")[0],
      degree,
    }))
    .sort((a, b) => b.degree - a.degree);

  // ==========================================================================
  // STAGE 5: Leak-Free Random Forest Propensity Classification
  // ==========================================================================
  onProgress(5, 80, "Training Random Forest purchase-intent classifier...");

  // Keep customers with >= minEvents views to prevent deterministic leakage
  const clfIndices: number[] = [];
  for (let i = 0; i < nCust; i++) {
    if (customers[i].total_views >= minEvents) clfIndices.push(i);
  }

  const nClf = clfIndices.length;
  const clfCatFreq = new Map<string, number>();
  for (const idx of clfIndices) {
    const cat = customers[idx].preferred_category;
    clfCatFreq.set(cat, (clfCatFreq.get(cat) ?? 0) + 1);
  }
  const clfKeptSet = new Set(
    Array.from(clfCatFreq.entries())
      .filter(([, cnt]) => cnt / Math.max(1, nClf) > 0.03)
      .map(([cat]) => cat)
  );
  const clfGrouped = clfIndices.map((idx) =>
    clfKeptSet.has(customers[idx].preferred_category)
      ? customers[idx].preferred_category
      : "other"
  );
  const clfDummies = Array.from(new Set(clfGrouped)).sort();
  const clfDummyMap = new Map<string, number>();
  clfDummies.forEach((d, i) => clfDummyMap.set(d, i));

  const clfFeatureNames = [
    "total_views",
    "total_sessions",
    "avg_item_price",
    ...clfDummies.map((d) => `cat_${d}`),
  ];
  const nClfCols = clfFeatureNames.length;
  const XClf = new Float64Array(nClf * nClfCols);
  const yClf = new Uint8Array(nClf);

  for (let i = 0; i < nClf; i++) {
    const cust = customers[clfIndices[i]];
    const off = i * nClfCols;
    XClf[off + 0] = cust.total_views;
    XClf[off + 1] = cust.total_sessions;
    XClf[off + 2] = cust.avg_item_price;
    XClf[off + 3 + clfDummyMap.get(clfGrouped[i])!] = 1;
    yClf[i] = cust.total_carts > 0 || cust.total_purchases > 0 ? 1 : 0;
  }

  const rf = trainAndEvaluateRandomForest(
    XClf,
    yClf,
    nClf,
    nClfCols,
    clfFeatureNames
  );

  // ==========================================================================
  // STAGE 6: Assemble Frontend Dashboard Payloads
  // ==========================================================================
  onProgress(6, 95, "Building campaign audiences and dashboard charts...");

  // Build cross-sell lookup from mined pairwise edges + multi-item rules
  const crossSellLookup = new Map<
    string,
    { category: string; label: string; lift: number }
  >();
  for (const edge of pairwiseEdges) {
    if (!crossSellLookup.has(edge.source)) {
      crossSellLookup.set(edge.source, {
        category: edge.target,
        label: formatCategoryLabel(edge.target),
        lift: edge.lift,
      });
    }
  }
  for (const rule of allRules.slice(0, 50)) {
    for (const ant of rule.antecedents) {
      if (crossSellLookup.has(ant)) continue;
      const con = rule.consequents.find((c) => c !== ant);
      if (con) {
        crossSellLookup.set(ant, {
          category: con,
          label: formatCategoryLabel(con),
          lift: rule.lift,
        });
      }
    }
  }

  let totalPurchases = 0;
  let totalRevenue = 0;
  let buyers = 0;
  const knownGlobalCats = new Map<string, number>();

  for (const c of customers) {
    totalPurchases += c.total_purchases;
    totalRevenue += c.total_spend;
    if (c.total_purchases > 0) buyers++;
    if (c.preferred_category !== "unknown") {
      knownGlobalCats.set(
        c.preferred_category,
        (knownGlobalCats.get(c.preferred_category) ?? 0) + 1
      );
    }
  }

  const topCategories = Array.from(knownGlobalCats.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([category, customer_count]) => ({
      category,
      label: formatCategoryLabel(category),
      customer_count,
      share_pct: Number(((customer_count / nCust) * 100).toFixed(2)),
    }));
  const fallbackCategory = topCategories[0]?.category ?? "unknown";

  const tierCounts = { High: 0, Medium: 0, Low: 0 };
  const scoredCustomers: (AudienceCustomer & { actual_target: number })[] = [];

  for (let i = 0; i < nClf; i++) {
    const custIdx = clfIndices[i];
    const cust = customers[custIdx];
    const prob = rf.probs[i];
    const tier: "High" | "Medium" | "Low" =
      prob >= 0.7 ? "High" : prob >= 0.45 ? "Medium" : "Low";
    tierCounts[tier]++;

    const cluster = kmeansLabels[custIdx];
    const persona = personaMeta.get(cluster)?.name ?? `Cluster ${cluster}`;
    const match = crossSellLookup.get(cust.preferred_category);
    const recCat = match
      ? match.category
      : cust.preferred_category !== "unknown"
        ? cust.preferred_category
        : fallbackCategory;
    const recLabel = match ? match.label : formatCategoryLabel(recCat);
    const recLift = match ? match.lift : null;
    const recType: AudienceCustomer["recommendation_type"] = match
      ? "cross_sell"
      : cust.preferred_category !== "unknown"
        ? "retarget_preferred"
        : "top_category";

    scoredCustomers.push({
      user_id: cust.user_id,
      cluster,
      persona,
      preferred_category: cust.preferred_category,
      category_label: formatCategoryLabel(cust.preferred_category),
      recommended_category: recCat,
      recommended_label: recLabel,
      recommended_lift: recLift,
      recommendation_type: recType,
      total_views: cust.total_views,
      total_sessions: cust.total_sessions,
      avg_item_price: Number(cust.avg_item_price.toFixed(2)),
      total_spend: Number(cust.total_spend.toFixed(2)),
      propensity_score: Number(prob.toFixed(4)),
      propensity_tier: tier,
      actual_target: yClf[i],
    });
  }

  const sampleAcrossPropensity = (
    list: AudienceCustomer[],
    limit: number
  ): AudienceCustomer[] => {
    if (list.length <= limit) return list;
    const bands = new Map<number, AudienceCustomer[]>();
    for (const c of list) {
      const b = Math.floor(c.propensity_score * 20);
      const bucket = bands.get(b);
      if (bucket) bucket.push(c);
      else bands.set(b, [c]);
    }
    const bandRng = createRng(42);
    const perBand = Math.max(1, Math.floor(limit / Math.max(1, bands.size)));
    const picked: AudienceCustomer[] = [];
    const seenIds = new Set<string>();

    for (const bucket of bands.values()) {
      const idx = sampleWithoutReplacement(
        bucket.length,
        Math.min(bucket.length, perBand),
        bandRng
      );
      for (let i = 0; i < idx.length; i++) {
        const item = bucket[idx[i]];
        picked.push(item);
        seenIds.add(item.user_id);
      }
    }

    for (const c of list) {
      if (picked.length >= limit) break;
      if (!seenIds.has(c.user_id)) {
        picked.push(c);
        seenIds.add(c.user_id);
      }
    }

    return picked.sort(
      (a, b) =>
        b.propensity_score - a.propensity_score || b.total_views - a.total_views
    );
  };

  const summarizeAudience = (
    list: AudienceCustomer[],
    title: string,
    goal: string
  ): CampaignAudience => {
    let sumP = 0;
    let sumV = 0;
    let sumPrice = 0;
    const catCnt = new Map<string, number>();

    for (const c of list) {
      sumP += c.propensity_score;
      sumV += c.total_views;
      sumPrice += c.avg_item_price;
      if (c.preferred_category !== "unknown") {
        catCnt.set(
          c.preferred_category,
          (catCnt.get(c.preferred_category) ?? 0) + 1
        );
      }
    }

    let topCat = fallbackCategory;
    let topCnt = 0;
    for (const [cat, cnt] of catCnt.entries()) {
      if (cnt > topCnt) {
        topCnt = cnt;
        topCat = cat;
      }
    }

    const threshold_counts: Record<string, number> = {};
    for (let th = 45; th <= 95; th += 5) {
      const cutoff = th / 100;
      let cnt = 0;
      for (const c of list) {
        if (c.propensity_score >= cutoff) cnt++;
      }
      threshold_counts[cutoff.toFixed(2)] = cnt;
    }

    return {
      title,
      goal,
      audience_size: list.length,
      avg_propensity: list.length ? Number((sumP / list.length).toFixed(4)) : 0,
      avg_views: list.length ? Number((sumV / list.length).toFixed(2)) : 0,
      avg_item_price: list.length ? Number((sumPrice / list.length).toFixed(2)) : 0,
      top_category: topCat,
      top_category_label: formatCategoryLabel(topCat),
      threshold_counts,
      sample_customers: sampleAcrossPropensity(list, 200),
    };
  };

  const stripInternal = (
    list: (AudienceCustomer & { actual_target: number })[]
  ): AudienceCustomer[] =>
    list.map(({ actual_target: _ignored, ...rest }) => rest);

  const retargetingList = stripInternal(
    scoredCustomers
      .filter((c) => c.actual_target === 0 && c.propensity_tier === "High")
      .sort(
        (a, b) =>
          b.propensity_score - a.propensity_score || b.total_views - a.total_views
      )
  );

  const vipList = stripInternal(
    scoredCustomers
      .filter((c) => c.persona === "Top Spenders")
      .sort(
        (a, b) =>
          b.total_spend - a.total_spend || b.propensity_score - a.propensity_score
      )
  );

  const highTicketList = stripInternal(
    scoredCustomers
      .filter(
        (c) =>
          c.persona === "Premium Browsers" &&
          c.actual_target === 0 &&
          (c.propensity_tier === "High" || c.propensity_tier === "Medium")
      )
      .sort(
        (a, b) =>
          b.propensity_score - a.propensity_score ||
          b.avg_item_price - a.avg_item_price
      )
  );

  const overview: OverviewData = {
    kpis: {
      total_customers: nCust,
      total_events: cleanedRows,
      total_purchases: totalPurchases,
      total_revenue: Number(totalRevenue.toFixed(2)),
      buyer_conversion_rate_pct: Number(((buyers / nCust) * 100).toFixed(2)),
      high_intent_retargeting_count: retargetingList.length,
    },
    model_highlights: {
      n_clusters: rawProfiles.length,
      kmeans_silhouette: Number(kmeansSil.toFixed(4)),
      agglomerative_silhouette: Number(aggSil.toFixed(4)),
      association_rules_count: allRules.length,
      rf_roc_auc: Number(rf.rocAuc.toFixed(4)),
      rf_f1_score: Number(rf.f1.toFixed(4)),
    },
    top_categories: topCategories,
  };

  const clusters: ClustersData = {
    n_clusters: rawProfiles.length,
    evaluation_sample_size: evalIdx.length,
    kmeans_silhouette: Number(kmeansSil.toFixed(4)),
    agglomerative_silhouette: Number(aggSil.toFixed(4)),
    personas,
    pca_sample: pcaSample,
  };

  const associations: AssociationsData = {
    benchmark: {
      sessions_analyzed: transactions.length,
      unique_categories: idToCat.length,
      min_support: minSupport,
      frequent_itemsets_count: fpItemsets.size,
      apriori_runtime_ms: Number(apMs.toFixed(2)),
      fpgrowth_runtime_ms: Number(fpMs.toFixed(2)),
      algorithms_match: exactMatch,
    },
    thresholds: {
      min_support: minSupport,
      min_confidence: minConfidence,
      min_lift: minLift,
    },
    total_rules: allRules.length,
    graph: {
      nodes: graphNodes,
      edges: pairwiseEdges,
    },
    top_rules: allRules.slice(0, 50),
  };

  const campaigns: CampaignsData = {
    model_metrics: {
      model: "RandomForestClassifier (Browser Web Worker)",
      train_samples: rf.trainCount,
      test_samples: rf.testCount,
      positive_rate: Number(rf.positiveRate.toFixed(4)),
      accuracy: Number(rf.accuracy.toFixed(4)),
      precision: Number(rf.precision.toFixed(4)),
      recall: Number(rf.recall.toFixed(4)),
      f1_score: Number(rf.f1.toFixed(4)),
      roc_auc: Number(rf.rocAuc.toFixed(4)),
      pr_auc: Number(rf.prAuc.toFixed(4)),
      confusion_matrix: rf.cm,
      feature_importances: rf.importances,
    },
    propensity_tier_counts: tierCounts,
    audiences: {
      high_intent_retargeting: summarizeAudience(
        retargetingList,
        "High-Intent Retargeting",
        "Convert view-only shoppers with ≥70% predicted cart/purchase intent."
      ),
      vip_loyalty: summarizeAudience(
        vipList,
        "Top Spenders Loyalty",
        "Retain top-spending buyers with bundled accessory recommendations."
      ),
      high_ticket_window_shoppers: summarizeAudience(
        highTicketList,
        "Premium Browsers",
        "Nudge premium product researchers with price-drop alerts or financing offers."
      ),
    },
  };

  const runtimeMs = Math.round(performance.now() - startTime);
  onProgress(6, 100, `Analysis complete in ${(runtimeMs / 1000).toFixed(2)}s`);

  return {
    overview,
    clusters,
    associations,
    campaigns,
    meta: {
      filename: file.name,
      rawRows,
      cleanedRows,
      customers: nCust,
      runtimeMs,
    },
  };
}
