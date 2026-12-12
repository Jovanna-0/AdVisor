/**
 * Pure TypeScript implementations of the AdVisor ML models:
 * K-Means++, Ward Agglomerative Clustering, Silhouette Score, 2D PCA,
 * Apriori, FP-Growth, Association Rules, and Class-Balanced Random Forest.
 */

export function createRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleWithoutReplacement(
  n: number,
  k: number,
  rng: () => number
): Int32Array {
  const count = Math.min(n, k);
  const indices = new Int32Array(n);
  for (let i = 0; i < n; i++) indices[i] = i;
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(rng() * (n - i));
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }
  return indices.slice(0, count);
}

// ============================================================================
// 1. K-Means++ Clustering
// ============================================================================

export function runKMeans(
  X: Float64Array,
  nRows: number,
  nCols: number,
  k: number,
  seed = 42,
  nInit = 5,
  maxIter = 40
): Int32Array {
  const actualK = Math.min(k, Math.max(1, nRows));
  const rng = createRng(seed);

  let bestLabels = new Int32Array(nRows);
  let bestInertia = Infinity;

  for (let init = 0; init < nInit; init++) {
    const centroids = new Float64Array(actualK * nCols);

    // K-Means++ seeding
    const first = Math.floor(rng() * nRows);
    for (let d = 0; d < nCols; d++) centroids[d] = X[first * nCols + d];

    const minDistSq = new Float64Array(nRows).fill(Infinity);
    for (let c = 1; c < actualK; c++) {
      let sumDist = 0;
      const prevOff = (c - 1) * nCols;
      for (let i = 0; i < nRows; i++) {
        const rowOff = i * nCols;
        let dist = 0;
        for (let d = 0; d < nCols; d++) {
          const diff = X[rowOff + d] - centroids[prevOff + d];
          dist += diff * diff;
        }
        if (dist < minDistSq[i]) minDistSq[i] = dist;
        sumDist += minDistSq[i];
      }

      let target = rng() * sumDist;
      let chosen = Math.floor(rng() * nRows);
      if (sumDist > 0) {
        for (let i = 0; i < nRows; i++) {
          target -= minDistSq[i];
          if (target <= 0) {
            chosen = i;
            break;
          }
        }
      }
      for (let d = 0; d < nCols; d++) {
        centroids[c * nCols + d] = X[chosen * nCols + d];
      }
    }

    const labels = new Int32Array(nRows);
    const counts = new Int32Array(actualK);
    const sums = new Float64Array(actualK * nCols);
    let inertia = 0;

    for (let iter = 0; iter < maxIter; iter++) {
      let changed = 0;
      inertia = 0;
      counts.fill(0);
      sums.fill(0);

      for (let i = 0; i < nRows; i++) {
        const rowOff = i * nCols;
        let bestC = 0;
        let bestD = Infinity;
        for (let c = 0; c < actualK; c++) {
          const cOff = c * nCols;
          let dist = 0;
          for (let d = 0; d < nCols; d++) {
            const diff = X[rowOff + d] - centroids[cOff + d];
            dist += diff * diff;
          }
          if (dist < bestD) {
            bestD = dist;
            bestC = c;
          }
        }
        if (labels[i] !== bestC) {
          labels[i] = bestC;
          changed++;
        }
        inertia += bestD;
        counts[bestC]++;
        const sOff = bestC * nCols;
        for (let d = 0; d < nCols; d++) sums[sOff + d] += X[rowOff + d];
      }

      for (let c = 0; c < actualK; c++) {
        const cOff = c * nCols;
        if (counts[c] > 0) {
          const inv = 1 / counts[c];
          for (let d = 0; d < nCols; d++) centroids[cOff + d] = sums[cOff + d] * inv;
        } else {
          const fallback = Math.floor(rng() * nRows);
          for (let d = 0; d < nCols; d++) {
            centroids[cOff + d] = X[fallback * nCols + d];
          }
        }
      }

      if (changed === 0 && iter > 0) break;
    }

    if (inertia < bestInertia) {
      bestInertia = inertia;
      bestLabels = labels;
    }
  }

  return bestLabels;
}

// ============================================================================
// 2. Ward Agglomerative Clustering (Lance-Williams exact updates)
// ============================================================================

export function runAgglomerativeWard(
  X: Float64Array,
  sampleIdx: Int32Array,
  nCols: number,
  k: number
): Int32Array {
  const m = sampleIdx.length;
  const actualK = Math.min(k, Math.max(1, m));
  if (m <= actualK) {
    const out = new Int32Array(m);
    for (let i = 0; i < m; i++) out[i] = i;
    return out;
  }

  // Pairwise squared Euclidean distance matrix (upper triangle mirrored)
  const distSq = new Float64Array(m * m);
  for (let i = 0; i < m; i++) {
    const offI = sampleIdx[i] * nCols;
    for (let j = i + 1; j < m; j++) {
      const offJ = sampleIdx[j] * nCols;
      let d = 0;
      for (let col = 0; col < nCols; col++) {
        const diff = X[offI + col] - X[offJ + col];
        d += diff * diff;
      }
      distSq[i * m + j] = d;
      distSq[j * m + i] = d;
    }
  }

  const active = new Uint8Array(m).fill(1);
  const sizes = new Int32Array(m).fill(1);
  const parent = new Int32Array(m);
  for (let i = 0; i < m; i++) parent[i] = i;

  const findRoot = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    while (parent[x] !== r) {
      const next = parent[x];
      parent[x] = r;
      x = next;
    }
    return r;
  };

  // Track nearest neighbor per active cluster for fast O(m^2) Ward merging
  const nn = new Int32Array(m);
  const nnDist = new Float64Array(m);

  const updateNN = (i: number) => {
    let bestJ = -1;
    let bestD = Infinity;
    const rowOff = i * m;
    for (let j = 0; j < m; j++) {
      if (j !== i && active[j]) {
        const d = distSq[rowOff + j];
        if (d < bestD) {
          bestD = d;
          bestJ = j;
        }
      }
    }
    nn[i] = bestJ;
    nnDist[i] = bestD;
  };

  for (let i = 0; i < m; i++) updateNN(i);

  let remaining = m;
  while (remaining > actualK) {
    let bestA = -1;
    let bestB = -1;
    let minD = Infinity;
    for (let i = 0; i < m; i++) {
      if (active[i] && nnDist[i] < minD) {
        minD = nnDist[i];
        bestA = i;
        bestB = nn[i];
      }
    }
    if (bestA < 0 || bestB < 0) break;

    const sizeA = sizes[bestA];
    const sizeB = sizes[bestB];
    const sizeAB = sizeA + sizeB;
    const dAB = distSq[bestA * m + bestB];

    // Merge bestB into bestA via Ward Lance-Williams formula
    active[bestB] = 0;
    parent[bestB] = bestA;
    sizes[bestA] = sizeAB;
    remaining--;

    for (let c = 0; c < m; c++) {
      if (!active[c] || c === bestA) continue;
      const sizeC = sizes[c];
      const dAC = distSq[bestA * m + c];
      const dBC = distSq[bestB * m + c];
      const newD =
        ((sizeA + sizeC) * dAC + (sizeB + sizeC) * dBC - sizeC * dAB) /
        (sizeAB + sizeC);
      distSq[bestA * m + c] = newD;
      distSq[c * m + bestA] = newD;
    }

    updateNN(bestA);
    for (let c = 0; c < m; c++) {
      if (!active[c] || c === bestA) continue;
      if (nn[c] === bestA || nn[c] === bestB) {
        updateNN(c);
      } else {
        const d = distSq[c * m + bestA];
        if (d < nnDist[c]) {
          nn[c] = bestA;
          nnDist[c] = d;
        }
      }
    }
  }

  // Remap surviving roots to contiguous cluster IDs 0..actualK-1
  const rootToLabel = new Map<number, number>();
  const labels = new Int32Array(m);
  for (let i = 0; i < m; i++) {
    const root = findRoot(i);
    let lbl = rootToLabel.get(root);
    if (lbl === undefined) {
      lbl = rootToLabel.size;
      rootToLabel.set(root, lbl);
    }
    labels[i] = lbl;
  }
  return labels;
}

// ============================================================================
// 3. Silhouette Score (Euclidean)
// ============================================================================

export function computeSilhouetteScore(
  X: Float64Array,
  sampleIdx: Int32Array,
  sampleLabels: Int32Array,
  nCols: number
): number {
  const m = sampleIdx.length;
  const uniqueLabels = Array.from(new Set(sampleLabels));
  if (uniqueLabels.length < 2 || m < 3) return 0;

  const labelToSlot = new Map<number, number>();
  uniqueLabels.forEach((lbl, idx) => labelToSlot.set(lbl, idx));
  const numC = uniqueLabels.length;

  const clusterCounts = new Int32Array(numC);
  const slots = new Int32Array(m);
  for (let i = 0; i < m; i++) {
    const s = labelToSlot.get(sampleLabels[i])!;
    slots[i] = s;
    clusterCounts[s]++;
  }

  const distSums = new Float64Array(numC);
  let totalSil = 0;

  for (let i = 0; i < m; i++) {
    distSums.fill(0);
    const offI = sampleIdx[i] * nCols;
    for (let j = 0; j < m; j++) {
      if (i === j) continue;
      const offJ = sampleIdx[j] * nCols;
      let d2 = 0;
      for (let col = 0; col < nCols; col++) {
        const diff = X[offI + col] - X[offJ + col];
        d2 += diff * diff;
      }
      distSums[slots[j]] += Math.sqrt(d2);
    }

    const ownSlot = slots[i];
    if (clusterCounts[ownSlot] <= 1) continue;
    const a = distSums[ownSlot] / (clusterCounts[ownSlot] - 1);

    let b = Infinity;
    for (let c = 0; c < numC; c++) {
      if (c === ownSlot || clusterCounts[c] === 0) continue;
      const meanD = distSums[c] / clusterCounts[c];
      if (meanD < b) b = meanD;
    }

    const denom = Math.max(a, b);
    if (denom > 0) totalSil += (b - a) / denom;
  }

  return totalSil / m;
}

// ============================================================================
// 4. Exact 2D PCA via Covariance Matrix + Jacobi Eigendecomposition
// ============================================================================

export function computePca2D(
  X: Float64Array,
  nRows: number,
  nCols: number
): Float64Array {
  const coords = new Float64Array(nRows * 2);
  if (nRows === 0 || nCols === 0) return coords;

  // Mean-center features
  const means = new Float64Array(nCols);
  for (let i = 0; i < nRows; i++) {
    const off = i * nCols;
    for (let j = 0; j < nCols; j++) means[j] += X[off + j];
  }
  for (let j = 0; j < nCols; j++) means[j] /= nRows;

  // Build symmetric covariance matrix (nCols x nCols)
  const cov = new Float64Array(nCols * nCols);
  for (let i = 0; i < nRows; i++) {
    const off = i * nCols;
    for (let a = 0; a < nCols; a++) {
      const va = X[off + a] - means[a];
      for (let b = a; b < nCols; b++) {
        cov[a * nCols + b] += va * (X[off + b] - means[b]);
      }
    }
  }
  const scale = 1 / Math.max(1, nRows - 1);
  for (let a = 0; a < nCols; a++) {
    for (let b = a; b < nCols; b++) {
      const v = cov[a * nCols + b] * scale;
      cov[a * nCols + b] = v;
      cov[b * nCols + a] = v;
    }
  }

  // Cyclic Jacobi eigensolver on small symmetric d x d matrix
  const vecs = new Float64Array(nCols * nCols);
  for (let i = 0; i < nCols; i++) vecs[i * nCols + i] = 1;

  for (let sweep = 0; sweep < 40; sweep++) {
    let maxOff = 0;
    for (let p = 0; p < nCols - 1; p++) {
      for (let q = p + 1; q < nCols; q++) {
        const apq = cov[p * nCols + q];
        if (Math.abs(apq) > maxOff) maxOff = Math.abs(apq);
        if (Math.abs(apq) < 1e-12) continue;

        const app = cov[p * nCols + p];
        const aqq = cov[q * nCols + q];
        const tau = (aqq - app) / (2 * apq);
        const t =
          tau >= 0
            ? 1 / (tau + Math.sqrt(1 + tau * tau))
            : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;

        cov[p * nCols + p] = app - t * apq;
        cov[q * nCols + q] = aqq + t * apq;
        cov[p * nCols + q] = 0;
        cov[q * nCols + p] = 0;

        for (let r = 0; r < nCols; r++) {
          if (r === p || r === q) continue;
          const arp = cov[r * nCols + p];
          const arq = cov[r * nCols + q];
          const nrp = c * arp - s * arq;
          const nrq = s * arp + c * arq;
          cov[r * nCols + p] = nrp;
          cov[p * nCols + r] = nrp;
          cov[r * nCols + q] = nrq;
          cov[q * nCols + r] = nrq;
        }

        for (let r = 0; r < nCols; r++) {
          const vrp = vecs[r * nCols + p];
          const vrq = vecs[r * nCols + q];
          vecs[r * nCols + p] = c * vrp - s * vrq;
          vecs[r * nCols + q] = s * vrp + c * vrq;
        }
      }
    }
    if (maxOff < 1e-10) break;
  }

  // Pick top 2 eigenvectors by eigenvalue
  const eigOrder = Array.from({ length: nCols }, (_, i) => i).sort(
    (a, b) => cov[b * nCols + b] - cov[a * nCols + a]
  );
  const pc1 = eigOrder[0];
  const pc2 = eigOrder[1] ?? eigOrder[0];

  for (let i = 0; i < nRows; i++) {
    const off = i * nCols;
    let x = 0;
    let y = 0;
    for (let j = 0; j < nCols; j++) {
      const centered = X[off + j] - means[j];
      x += centered * vecs[j * nCols + pc1];
      if (nCols > 1) y += centered * vecs[j * nCols + pc2];
    }
    coords[i * 2] = x;
    coords[i * 2 + 1] = y;
  }

  return coords;
}

// ============================================================================
// 5. Apriori + FP-Growth + Association Rules
// ============================================================================

export interface FrequentItemset {
  items: number[];
  support: number;
}

function keyOf(items: number[]): string {
  return items.join(",");
}

export function runApriori(
  transactions: number[][],
  minSupport: number
): Map<string, FrequentItemset> {
  const n = transactions.length;
  const result = new Map<string, FrequentItemset>();
  if (n === 0) return result;
  const minCount = Math.ceil(minSupport * n - 1e-12);

  // L1
  const itemCounts = new Map<number, number>();
  for (const tx of transactions) {
    for (const item of tx) {
      itemCounts.set(item, (itemCounts.get(item) ?? 0) + 1);
    }
  }

  let prevLevel: number[][] = [];
  for (const [item, count] of Array.from(itemCounts.entries()).sort((a, b) => a[0] - b[0])) {
    if (count >= minCount) {
      const arr = [item];
      prevLevel.push(arr);
      result.set(keyOf(arr), { items: arr, support: count / n });
    }
  }

  // Store each transaction as a Set for quick candidate containment checks
  const txSets = transactions.map((tx) => new Set(tx));

  for (let k = 2; prevLevel.length > 0 && k <= 5; k++) {
    const prevSet = new Set(prevLevel.map(keyOf));
    const candidates: number[][] = [];
    const seen = new Set<string>();

    for (let i = 0; i < prevLevel.length; i++) {
      for (let j = i + 1; j < prevLevel.length; j++) {
        const a = prevLevel[i];
        const b = prevLevel[j];
        let samePrefix = true;
        for (let p = 0; p < k - 2; p++) {
          if (a[p] !== b[p]) {
            samePrefix = false;
            break;
          }
        }
        if (!samePrefix) break;

        const cand = [...a, b[k - 2]].sort((x, y) => x - y);
        const ck = keyOf(cand);
        if (seen.has(ck)) continue;
        seen.add(ck);

        // Downward closure pruning
        let allSubsetsFreq = true;
        for (let skip = 0; skip < k; skip++) {
          const sub = cand.filter((_, idx) => idx !== skip);
          if (!prevSet.has(keyOf(sub))) {
            allSubsetsFreq = false;
            break;
          }
        }
        if (allSubsetsFreq) candidates.push(cand);
      }
    }

    if (candidates.length === 0) break;

    const nextLevel: number[][] = [];
    for (const cand of candidates) {
      let count = 0;
      for (const txSet of txSets) {
        let ok = true;
        for (const item of cand) {
          if (!txSet.has(item)) {
            ok = false;
            break;
          }
        }
        if (ok) count++;
      }
      if (count >= minCount) {
        nextLevel.push(cand);
        result.set(keyOf(cand), { items: cand, support: count / n });
      }
    }
    prevLevel = nextLevel;
  }

  return result;
}

interface FPNode {
  item: number;
  count: number;
  parent: FPNode | null;
  children: Map<number, FPNode>;
  link: FPNode | null;
}

export function runFPGrowth(
  transactions: number[][],
  minSupport: number
): Map<string, FrequentItemset> {
  const n = transactions.length;
  const result = new Map<string, FrequentItemset>();
  if (n === 0) return result;
  const minCount = Math.ceil(minSupport * n - 1e-12);

  const mine = (
    weightedTxs: { items: number[]; weight: number }[],
    suffix: number[]
  ) => {
    if (suffix.length >= 5) return;

    const counts = new Map<number, number>();
    for (const tx of weightedTxs) {
      for (const item of tx.items) {
        counts.set(item, (counts.get(item) ?? 0) + tx.weight);
      }
    }

    const freqItems = Array.from(counts.entries())
      .filter(([, cnt]) => cnt >= minCount)
      .sort((a, b) => b[1] - a[1] || a[0] - b[0]);

    if (freqItems.length === 0) return;

    const order = new Map<number, number>();
    freqItems.forEach(([item], idx) => order.set(item, idx));

    const root: FPNode = {
      item: -1,
      count: 0,
      parent: null,
      children: new Map(),
      link: null,
    };
    const headerHead = new Map<number, FPNode>();
    const headerTail = new Map<number, FPNode>();

    for (const tx of weightedTxs) {
      const filtered = tx.items
        .filter((item) => order.has(item))
        .sort((a, b) => order.get(a)! - order.get(b)!);

      let curr = root;
      for (const item of filtered) {
        let child = curr.children.get(item);
        if (!child) {
          child = {
            item,
            count: 0,
            parent: curr,
            children: new Map(),
            link: null,
          };
          curr.children.set(item, child);
          const tail = headerTail.get(item);
          if (tail) {
            tail.link = child;
          } else {
            headerHead.set(item, child);
          }
          headerTail.set(item, child);
        }
        child.count += tx.weight;
        curr = child;
      }
    }

    // Mine from least frequent item upward
    for (let i = freqItems.length - 1; i >= 0; i--) {
      const [item, count] = freqItems[i];
      const newPattern = [...suffix, item].sort((a, b) => a - b);
      result.set(keyOf(newPattern), {
        items: newPattern,
        support: count / n,
      });

      const condTxs: { items: number[]; weight: number }[] = [];
      let node = headerHead.get(item) ?? null;
      while (node) {
        const prefix: number[] = [];
        let anc = node.parent;
        while (anc && anc.item !== -1) {
          prefix.push(anc.item);
          anc = anc.parent;
        }
        if (prefix.length > 0) {
          condTxs.push({ items: prefix, weight: node.count });
        }
        node = node.link;
      }

      if (condTxs.length > 0) {
        mine(condTxs, newPattern);
      }
    }
  };

  mine(
    transactions.map((items) => ({ items, weight: 1 })),
    []
  );
  return result;
}

export interface MinedRule {
  antecedents: string[];
  consequents: string[];
  antecedent_len: number;
  consequent_len: number;
  support: number;
  confidence: number;
  lift: number;
  leverage: number;
}

export function buildAssociationRules(
  itemsets: Map<string, FrequentItemset>,
  idToCategory: string[],
  minConfidence: number,
  minLift: number
): MinedRule[] {
  const rules: MinedRule[] = [];

  for (const { items, support } of itemsets.values()) {
    const len = items.length;
    if (len < 2) continue;

    const totalMasks = (1 << len) - 1;
    for (let mask = 1; mask < totalMasks; mask++) {
      const ant: number[] = [];
      const con: number[] = [];
      for (let bit = 0; bit < len; bit++) {
        if (mask & (1 << bit)) ant.push(items[bit]);
        else con.push(items[bit]);
      }

      const antSup = itemsets.get(keyOf(ant))?.support;
      const conSup = itemsets.get(keyOf(con))?.support;
      if (!antSup || !conSup) continue;

      const confidence = support / antSup;
      if (confidence < minConfidence) continue;

      const lift = confidence / conSup;
      if (lift < minLift) continue;

      const leverage = support - antSup * conSup;
      rules.push({
        antecedents: ant.map((id) => idToCategory[id]).sort(),
        consequents: con.map((id) => idToCategory[id]).sort(),
        antecedent_len: ant.length,
        consequent_len: con.length,
        support: Number(support.toFixed(4)),
        confidence: Number(confidence.toFixed(4)),
        lift: Number(lift.toFixed(4)),
        leverage: Number(leverage.toFixed(4)),
      });
    }
  }

  rules.sort(
    (a, b) =>
      b.lift - a.lift || b.confidence - a.confidence || b.support - a.support
  );
  return rules;
}

// ============================================================================
// 6. Class-Balanced Random Forest Classifier + Holdout Metrics
// ============================================================================

interface TreeNode {
  isLeaf: boolean;
  prob: number;
  feature?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

export interface RandomForestResult {
  probs: Float64Array;
  trainCount: number;
  testCount: number;
  positiveRate: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  rocAuc: number;
  prAuc: number;
  cm: { tn: number; fp: number; fn: number; tp: number };
  importances: { feature: string; importance: number }[];
  testFlags: Uint8Array;
}

export function trainAndEvaluateRandomForest(
  X: Float64Array,
  y: Uint8Array,
  nRows: number,
  nCols: number,
  featureNames: string[],
  options = {
    testSize: 0.2,
    nEstimators: 50,
    maxDepth: 10,
    minSamplesLeaf: 15,
    seed: 42,
  }
): RandomForestResult {
  const rng = createRng(options.seed);

  // Stratified 80/20 split
  const posIdx: number[] = [];
  const negIdx: number[] = [];
  for (let i = 0; i < nRows; i++) {
    if (y[i] === 1) posIdx.push(i);
    else negIdx.push(i);
  }

  const shuffle = (arr: number[]) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
  };
  shuffle(posIdx);
  shuffle(negIdx);

  const nPosTest = Math.max(1, Math.round(posIdx.length * options.testSize));
  const nNegTest = Math.max(1, Math.round(negIdx.length * options.testSize));

  const testIdx = [...posIdx.slice(0, nPosTest), ...negIdx.slice(0, nNegTest)];
  const trainIdx = [...posIdx.slice(nPosTest), ...negIdx.slice(nNegTest)];

  const testFlags = new Uint8Array(nRows);
  for (const i of testIdx) testFlags[i] = 1;

  // Class-balanced weights matching sklearn class_weight="balanced"
  const nTrain = trainIdx.length;
  const nPosTrain = posIdx.length - nPosTest;
  const nNegTrain = negIdx.length - nNegTest;
  const wPos = nPosTrain > 0 ? nTrain / (2 * nPosTrain) : 1;
  const wNeg = nNegTrain > 0 ? nTrain / (2 * nNegTrain) : 1;

  // Precompute candidate thresholds per feature from a training sample
  const candidateThresholds: number[][] = [];
  const threshSampleSize = Math.min(nTrain, 2000);
  const samplePool = sampleWithoutReplacement(nTrain, threshSampleSize, rng);

  for (let col = 0; col < nCols; col++) {
    const vals: number[] = [];
    for (let s = 0; s < samplePool.length; s++) {
      vals.push(X[trainIdx[samplePool[s]] * nCols + col]);
    }
    vals.sort((a, b) => a - b);
    const uniq = Array.from(new Set(vals));
    if (uniq.length <= 1) {
      candidateThresholds.push([]);
    } else if (uniq.length <= 16) {
      const th: number[] = [];
      for (let u = 0; u < uniq.length - 1; u++) {
        th.push((uniq[u] + uniq[u + 1]) / 2);
      }
      candidateThresholds.push(th);
    } else {
      const th: number[] = [];
      const bins = 16;
      for (let b = 1; b < bins; b++) {
        const val = uniq[Math.floor((b * uniq.length) / bins)];
        if (th.length === 0 || val !== th[th.length - 1]) th.push(val);
      }
      candidateThresholds.push(th);
    }
  }

  const maxFeatures = Math.max(1, Math.floor(Math.sqrt(nCols)));
  const featureImportanceAcc = new Float64Array(nCols);

  const gini = (wp: number, wn: number) => {
    const tot = wp + wn;
    if (tot <= 0) return 0;
    const p = wp / tot;
    return 1 - p * p - (1 - p) * (1 - p);
  };

  const buildTree = (indices: Int32Array, depth: number): TreeNode => {
    let wp = 0;
    let wn = 0;
    for (let i = 0; i < indices.length; i++) {
      if (y[indices[i]] === 1) wp += wPos;
      else wn += wNeg;
    }
    const totW = wp + wn;
    const prob = totW > 0 ? wp / totW : 0;

    if (
      depth >= options.maxDepth ||
      indices.length < options.minSamplesLeaf * 2 ||
      wp === 0 ||
      wn === 0
    ) {
      return { isLeaf: true, prob };
    }

    const parentImpurity = gini(wp, wn);
    const featSample = sampleWithoutReplacement(nCols, maxFeatures, rng);

    let bestGain = 0;
    let bestFeat = -1;
    let bestThresh = 0;

    for (let f = 0; f < featSample.length; f++) {
      const col = featSample[f];
      const thresholds = candidateThresholds[col];
      if (thresholds.length === 0) continue;

      for (let t = 0; t < thresholds.length; t++) {
        const thresh = thresholds[t];
        let lPos = 0;
        let lNeg = 0;
        let lCount = 0;

        for (let i = 0; i < indices.length; i++) {
          const row = indices[i];
          if (X[row * nCols + col] <= thresh) {
            lCount++;
            if (y[row] === 1) lPos += wPos;
            else lNeg += wNeg;
          }
        }

        const rCount = indices.length - lCount;
        if (lCount < options.minSamplesLeaf || rCount < options.minSamplesLeaf) {
          continue;
        }

        const lW = lPos + lNeg;
        const rPos = wp - lPos;
        const rNeg = wn - lNeg;
        const rW = rPos + rNeg;

        const gain =
          totW * parentImpurity - lW * gini(lPos, lNeg) - rW * gini(rPos, rNeg);
        if (gain > bestGain) {
          bestGain = gain;
          bestFeat = col;
          bestThresh = thresh;
        }
      }
    }

    if (bestFeat < 0 || bestGain <= 1e-9) {
      return { isLeaf: true, prob };
    }

    featureImportanceAcc[bestFeat] += bestGain;

    const leftArr: number[] = [];
    const rightArr: number[] = [];
    for (let i = 0; i < indices.length; i++) {
      const row = indices[i];
      if (X[row * nCols + bestFeat] <= bestThresh) leftArr.push(row);
      else rightArr.push(row);
    }

    return {
      isLeaf: false,
      prob,
      feature: bestFeat,
      threshold: bestThresh,
      left: buildTree(Int32Array.from(leftArr), depth + 1),
      right: buildTree(Int32Array.from(rightArr), depth + 1),
    };
  };

  const predictTree = (node: TreeNode, rowOffset: number): number => {
    let curr = node;
    while (!curr.isLeaf) {
      curr =
        X[rowOffset + curr.feature!] <= curr.threshold!
          ? curr.left!
          : curr.right!;
    }
    return curr.prob;
  };

  // Cap bootstrap subsample at 20,000 rows per tree so even 140k-row uploads finish in ~1-2s
  const bootSize = Math.min(nTrain, 20000);
  const probs = new Float64Array(nRows);

  for (let t = 0; t < options.nEstimators; t++) {
    const boot = new Int32Array(bootSize);
    for (let i = 0; i < bootSize; i++) {
      boot[i] = trainIdx[Math.floor(rng() * nTrain)];
    }
    const tree = buildTree(boot, 0);

    for (let i = 0; i < nRows; i++) {
      probs[i] += predictTree(tree, i * nCols);
    }
  }

  for (let i = 0; i < nRows; i++) {
    probs[i] /= options.nEstimators;
  }

  // Evaluate holdout test metrics
  let tn = 0;
  let fp = 0;
  let fn = 0;
  let tp = 0;
  const testPairs: { p: number; y: number }[] = [];

  for (const idx of testIdx) {
    const p = probs[idx];
    const actual = y[idx];
    const pred = p >= 0.5 ? 1 : 0;
    if (actual === 1 && pred === 1) tp++;
    else if (actual === 0 && pred === 0) tn++;
    else if (actual === 0 && pred === 1) fp++;
    else fn++;
    testPairs.push({ p, y: actual });
  }

  const testCount = testIdx.length;
  const accuracy = testCount > 0 ? (tp + tn) / testCount : 0;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  // Exact ROC-AUC and PR-AUC over sorted probabilities
  testPairs.sort((a, b) => b.p - a.p);
  const totalPos = tp + fn;
  const totalNeg = tn + fp;

  let rocAuc = 0.5;
  let prAuc = totalPos > 0 ? totalPos / testCount : 0;

  if (totalPos > 0 && totalNeg > 0) {
    let cumTp = 0;
    let cumFp = 0;
    let prevTpr = 0;
    let prevFpr = 0;
    let prevRecall = 0;
    rocAuc = 0;
    prAuc = 0;

    let i = 0;
    while (i < testPairs.length) {
      let j = i;
      while (j < testPairs.length && testPairs[j].p === testPairs[i].p) {
        if (testPairs[j].y === 1) cumTp++;
        else cumFp++;
        j++;
      }
      const tpr = cumTp / totalPos;
      const fpr = cumFp / totalNeg;
      const prec = cumTp / (cumTp + cumFp);

      rocAuc += ((fpr - prevFpr) * (tpr + prevTpr)) / 2;
      prAuc += (tpr - prevRecall) * prec;

      prevTpr = tpr;
      prevFpr = fpr;
      prevRecall = tpr;
      i = j;
    }
  }

  // Normalize feature importances
  let impSum = 0;
  for (let i = 0; i < nCols; i++) impSum += featureImportanceAcc[i];
  const importances = featureNames
    .map((feature, idx) => ({
      feature,
      importance: Number((impSum > 0 ? featureImportanceAcc[idx] / impSum : 0).toFixed(4)),
    }))
    .sort((a, b) => b.importance - a.importance);

  return {
    probs,
    trainCount: nTrain,
    testCount,
    positiveRate: testCount > 0 ? totalPos / testCount : 0,
    accuracy,
    precision,
    recall,
    f1,
    rocAuc,
    prAuc,
    cm: { tn, fp, fn, tp },
    importances,
    testFlags,
  };
}
