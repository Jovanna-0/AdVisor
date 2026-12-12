"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ClusterPersona, PcaPoint } from "@/lib/types";

const CLUSTER_STYLE: Record<
  number,
  { color: string; shape: "circle" | "square" | "triangle" | "diamond" }
> = {
  0: { color: "#1E40AF", shape: "diamond" },
  1: { color: "#64748B", shape: "circle" },
  2: { color: "#059669", shape: "square" },
  3: { color: "#D97706", shape: "triangle" },
};

function drawShape(
  ctx: CanvasRenderingContext2D,
  shape: "circle" | "square" | "triangle" | "diamond",
  x: number,
  y: number,
  r: number
) {
  ctx.beginPath();
  if (shape === "circle") {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  } else if (shape === "square") {
    ctx.rect(x - r, y - r, r * 2, r * 2);
  } else if (shape === "triangle") {
    ctx.moveTo(x, y - r - 0.8);
    ctx.lineTo(x + r + 0.8, y + r);
    ctx.lineTo(x - r - 0.8, y + r);
    ctx.closePath();
  } else {
    ctx.moveTo(x, y - r - 0.8);
    ctx.lineTo(x + r + 0.8, y);
    ctx.lineTo(x, y + r + 0.8);
    ctx.lineTo(x - r - 0.8, y);
    ctx.closePath();
  }
  ctx.fill();
}

export function PcaScatterPlot({
  points,
  personas,
}: {
  points: PcaPoint[];
  personas: ClusterPersona[];
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visibleClusters, setVisibleClusters] = useState<Set<number>>(
    () => new Set(personas.map((p) => p.cluster))
  );
  const [hovered, setHovered] = useState<{
    point: PcaPoint;
    px: number;
    py: number;
  } | null>(null);

  const personaByCluster = useMemo(() => {
    const map = new Map<number, ClusterPersona>();
    for (const p of personas) map.set(p.cluster, p);
    return map;
  }, [personas]);

  const bounds = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    const padX = (maxX - minX) * 0.06 || 1;
    const padY = (maxY - minY) * 0.06 || 1;
    return {
      minX: minX - padX,
      maxX: maxX + padX,
      minY: minY - padY,
      maxY: maxY + padY,
    };
  }, [points]);

  const activePoints = useMemo(
    () => points.filter((p) => visibleClusters.has(p.cluster)),
    [points, visibleClusters]
  );

  const PADDING = { top: 20, right: 20, bottom: 42, left: 64 };
  const WIDTH = 760;
  const HEIGHT = 390;

  const project = (pt: PcaPoint) => {
    const plotW = WIDTH - PADDING.left - PADDING.right;
    const plotH = HEIGHT - PADDING.top - PADDING.bottom;
    const px =
      PADDING.left + ((pt.x - bounds.minX) / (bounds.maxX - bounds.minX)) * plotW;
    const py =
      PADDING.top +
      (1 - (pt.y - bounds.minY) / (bounds.maxY - bounds.minY)) * plotH;
    return { px, py };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = WIDTH * dpr;
    canvas.height = HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const plotW = WIDTH - PADDING.left - PADDING.right;
    const plotH = HEIGHT - PADDING.top - PADDING.bottom;

    // Grid lines
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const gx = PADDING.left + (plotW * i) / 4;
      const gy = PADDING.top + (plotH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, PADDING.top);
      ctx.lineTo(gx, PADDING.top + plotH);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(PADDING.left, gy);
      ctx.lineTo(PADDING.left + plotW, gy);
      ctx.stroke();
    }

    // Axis ticks and labels
    ctx.fillStyle = "#64748B";
    ctx.font = "11px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "center";
    for (let i = 0; i <= 4; i++) {
      const valX = bounds.minX + ((bounds.maxX - bounds.minX) * i) / 4;
      const gx = PADDING.left + (plotW * i) / 4;
      ctx.fillText(valX.toFixed(1), gx, HEIGHT - 22);
    }
    ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const valY = bounds.maxY - ((bounds.maxY - bounds.minY) * i) / 4;
      const gy = PADDING.top + (plotH * i) / 4;
      ctx.fillText(valY.toFixed(1), PADDING.left - 8, gy + 4);
    }

    ctx.fillStyle = "#475569";
    ctx.font = "600 11px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      "Buying & Spending Activity",
      PADDING.left + plotW / 2,
      HEIGHT - 5
    );

    ctx.save();
    ctx.translate(15, PADDING.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.fillText("Browsing Depth & Item Price", 0, 0);
    ctx.restore();

    // Draw scatter points with opacity 0.68 and distinct shape per cluster
    ctx.globalAlpha = 0.68;
    for (const pt of activePoints) {
      const style = CLUSTER_STYLE[pt.cluster] ?? CLUSTER_STYLE[0];
      const { px, py } = project(pt);
      ctx.fillStyle = style.color;
      drawShape(ctx, style.shape, px, py, 3.2);
    }
    ctx.globalAlpha = 1;

    // Highlight hovered point
    if (hovered) {
      const style = CLUSTER_STYLE[hovered.point.cluster] ?? CLUSTER_STYLE[0];
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 2;
      ctx.fillStyle = style.color;
      drawShape(ctx, style.shape, hovered.px, hovered.py, 5.5);
      ctx.stroke();
    }
  }, [activePoints, bounds, hovered]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    let closest: { point: PcaPoint; px: number; py: number; dist: number } | null =
      null;
    for (const pt of activePoints) {
      const { px, py } = project(pt);
      const dist = Math.hypot(mx - px, my - py);
      if (dist < 10 && (!closest || dist < closest.dist)) {
        closest = { point: pt, px, py, dist };
      }
    }
    setHovered(closest ? { point: closest.point, px: closest.px, py: closest.py } : null);
  };

  const toggleCluster = (clusterId: number) => {
    setVisibleClusters((prev) => {
      const next = new Set(prev);
      if (next.has(clusterId) && next.size > 1) {
        next.delete(clusterId);
      } else {
        next.add(clusterId);
      }
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {/* Interactive cluster toggle pills with color + marker shape legend */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter clusters">
        {personas.map((p) => {
          const style = CLUSTER_STYLE[p.cluster] ?? CLUSTER_STYLE[0];
          const isOn = visibleClusters.has(p.cluster);
          return (
            <button
              key={p.cluster}
              type="button"
              onClick={() => toggleCluster(p.cluster)}
              aria-pressed={isOn}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                isOn
                  ? "border-slate-300 bg-white text-slate-900 shadow-2xs"
                  : "border-slate-200 bg-slate-100 text-slate-400 line-through"
              }`}
            >
              <span
                className="inline-block h-2.5 w-2.5 rounded-xs"
                style={{
                  backgroundColor: style.color,
                  borderRadius: style.shape === "circle" ? "9999px" : "2px",
                  transform: style.shape === "diamond" ? "rotate(45deg)" : undefined,
                }}
                aria-hidden="true"
              />
              <span>{p.name}</span>
            </button>
          );
        })}
      </div>

      {/* HiDPI Canvas plot with floating tooltip */}
      <div className="relative overflow-hidden rounded-xl border border-[var(--color-border)] bg-white">
        <canvas
          ref={canvasRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHovered(null)}
          role="img"
          aria-label={`2D PCA scatter plot of ${activePoints.length} sampled customers across ${visibleClusters.size} clusters. See the persona summary table below for exact averages.`}
          className="block h-auto w-full cursor-crosshair"
          style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}
        />

        {hovered && (
          <div
            className="pointer-events-none absolute z-20 rounded-lg border border-blue-200 bg-white/95 px-3 py-2 text-xs shadow-md"
            style={{
              left: `${Math.min(72, Math.max(4, (hovered.px / WIDTH) * 100 + 2))}%`,
              top: `${Math.min(72, Math.max(4, (hovered.py / HEIGHT) * 100 - 12))}%`,
            }}
          >
            <p className="font-semibold text-[var(--color-heading)]">
              {personaByCluster.get(hovered.point.cluster)?.name ??
                `Cluster ${hovered.point.cluster}`}
            </p>
            <p className="font-mono-num text-[11px] text-slate-500">
              ID: {hovered.point.user_id}
            </p>
            <div className="mt-1 flex gap-3 font-mono-num text-slate-700">
              <span>Views: {hovered.point.views}</span>
              <span>Spend: ${hovered.point.spend.toFixed(2)}</span>
            </div>
          </div>
        )}
      </div>

      <p className="text-xs text-[var(--color-muted-foreground)]">
        Showing{" "}
        <span className="font-mono-num font-semibold text-slate-700">
          {activePoints.length.toLocaleString()}
        </span>{" "}
        sample customers (up to 500 per group). Click any group above to show or hide it.
      </p>
    </div>
  );
}
