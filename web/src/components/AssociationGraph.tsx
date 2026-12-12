"use client";

import { useMemo, useState } from "react";
import { InfoTooltip } from "@/components/InfoTooltip";
import type { AssociationEdge, AssociationNode } from "@/lib/types";

const GROUP_COLORS: Record<string, string> = {
  computers: "#1E40AF",
  stationery: "#0D9488",
  electronics: "#7C3AED",
};

export function AssociationGraph({
  nodes,
  edges,
}: {
  nodes: AssociationNode[];
  edges: AssociationEdge[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    nodes[0]?.id ?? null
  );

  // Place nodes on a clean, deterministic circular layout so labels never collide
  const layout = useMemo(() => {
    const cx = 320;
    const cy = 205;
    const rx = 215;
    const ry = 140;
    const coords = new Map<string, { x: number; y: number }>();

    nodes.forEach((node, idx) => {
      const angle = (idx / Math.max(nodes.length, 1)) * Math.PI * 2 - Math.PI / 2;
      coords.set(node.id, {
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle),
      });
    });
    return coords;
  }, [nodes]);

  // Deduplicate opposite-direction edges visually by rendering subtle curved arcs
  const connectedEdges = useMemo(() => {
    if (!selectedId) return edges;
    return edges.filter(
      (e) => e.source === selectedId || e.target === selectedId
    );
  }, [edges, selectedId]);

  const selectedNode = nodes.find((n) => n.id === selectedId) ?? null;

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {/* Interactive SVG network canvas */}
      <div className="lg:col-span-2 rounded-xl border border-[var(--color-border)] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-semibold text-[var(--color-heading)]">
              Category Pairing Map
            </h3>
            <InfoTooltip
              label="Category Pairing Map"
              content="Shows which single categories shoppers browse together. Thicker arrows mean stronger links; click any circle to inspect its details."
              size="sm"
            />
          </div>
          {selectedId && (
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="cursor-pointer rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Show All
            </button>
          )}
        </div>

        <svg
          viewBox="0 0 640 410"
          role="img"
          aria-label={`Product category association network graph connecting ${nodes.length} categories across ${edges.length} directed rules.`}
          className="h-auto w-full select-none"
        >
          <defs>
            <marker
              id="arrow-default"
              viewBox="0 0 10 10"
              refX="22"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#94A3B8" />
            </marker>
            <marker
              id="arrow-highlight"
              viewBox="0 0 10 10"
              refX="22"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#D97706" />
            </marker>
          </defs>

          {/* Directed edges */}
          {edges.map((edge, idx) => {
            const from = layout.get(edge.source);
            const to = layout.get(edge.target);
            if (!from || !to) return null;

            const isHighlighted =
              !selectedId ||
              edge.source === selectedId ||
              edge.target === selectedId;
            const isPrimary =
              selectedId &&
              (edge.source === selectedId || edge.target === selectedId);

            // Slight curve offset so bidirectional A->B and B->A arrows stay separable
            const dx = to.x - from.x;
            const dy = to.y - from.y;
            const mx = (from.x + to.x) / 2 - dy * 0.1;
            const my = (from.y + to.y) / 2 + dx * 0.1;
            const strokeW = Math.min(4.2, Math.max(1.2, edge.lift * 0.8));

            return (
              <path
                key={`${edge.source}-${edge.target}-${idx}`}
                d={`M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`}
                fill="none"
                stroke={isPrimary ? "#D97706" : "#90A4AE"}
                strokeOpacity={isHighlighted ? (isPrimary ? 0.92 : 0.45) : 0.12}
                strokeWidth={strokeW}
                markerEnd={
                  isPrimary ? "url(#arrow-highlight)" : "url(#arrow-default)"
                }
              />
            );
          })}

          {/* Category nodes (keyboard-focusable buttons via tabIndex + Enter/Space) */}
          {nodes.map((node) => {
            const pos = layout.get(node.id);
            if (!pos) return null;
            const isSelected = selectedId === node.id;
            const isNeighbor =
              !selectedId ||
              isSelected ||
              edges.some(
                (e) =>
                  (e.source === selectedId && e.target === node.id) ||
                  (e.target === selectedId && e.source === node.id)
              );
            const radius = 14 + Math.min(10, node.degree * 1.1);
            const fill = GROUP_COLORS[node.group] ?? "#1E40AF";

            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                aria-label={`${node.label}, ${node.degree} connections`}
                aria-pressed={isSelected}
                onClick={() =>
                  setSelectedId((prev) => (prev === node.id ? null : node.id))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId((prev) => (prev === node.id ? null : node.id));
                  }
                }}
                className="cursor-pointer outline-none"
                style={{ opacity: isNeighbor ? 1 : 0.3 }}
              >
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={radius}
                  fill={isSelected ? "#D97706" : fill}
                  stroke={isSelected ? "#1E3A8A" : "#FFFFFF"}
                  strokeWidth={isSelected ? 3 : 2.5}
                />
                <text
                  x={pos.x}
                  y={pos.y + 4}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="11"
                  fontWeight="700"
                  className="font-mono-num"
                >
                  {node.degree}
                </text>
                <rect
                  x={pos.x - 54}
                  y={pos.y + radius + 5}
                  width="108"
                  height="20"
                  rx="4"
                  fill="#F8FAFC"
                  fillOpacity="0.92"
                />
                <text
                  x={pos.x}
                  y={pos.y + radius + 19}
                  textAnchor="middle"
                  fill="#0F172A"
                  fontSize="11.5"
                  fontWeight="600"
                >
                  {node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Accessible adjacency detail panel */}
      <div className="flex flex-col rounded-xl border border-[var(--color-border)] bg-white p-4 lg:h-0 lg:min-h-full">
        <div className="shrink-0 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Selected Category Inspector
            </p>
            <InfoTooltip
              label="Selected Category Inspector"
              size="sm"
              content={
                <span className="block space-y-1">
                  <span className="block">
                    <strong className="text-slate-800">Lift:</strong> How many times more likely both categories appear together than by chance.
                  </span>
                  <span className="block">
                    <strong className="text-slate-800">Conf:</strong> Share of shoppers viewing the first category who also view the second.
                  </span>
                  <span className="block">
                    <strong className="text-slate-800">Sup:</strong> Share of multi-category sessions that include both.
                  </span>
                  <span className="block">
                    <strong className="text-slate-800">Leverage:</strong> Extra share of sessions where both appear together above random chance.
                  </span>
                </span>
              }
            />
          </div>
          <h3 className="mt-1 text-base font-bold text-[var(--color-heading)]">
            {selectedNode ? selectedNode.label : "All Pairwise Connections"}
          </h3>
          <p className="font-mono-num text-xs text-slate-500">
            {selectedNode
              ? `${selectedNode.id} · ${connectedEdges.length} rules`
              : `${edges.length} directed 1-to-1 rules`}
          </p>
        </div>

        <ul className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto max-h-80 pr-1 lg:max-h-none">
          {connectedEdges.map((edge, idx) => (
            <li
              key={`${edge.source}-${edge.target}-${idx}`}
              className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                <span className="truncate">
                  {edge.source.split(".").pop()} → {edge.target.split(".").pop()}
                </span>
                <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-amber-900">
                  {edge.lift.toFixed(2)}× lift
                </span>
              </div>
              <div className="mt-1.5 flex gap-4 font-mono-num text-[11px] text-slate-600">
                <span>Conf: {(edge.confidence * 100).toFixed(1)}%</span>
                <span>Sup: {(edge.support * 100).toFixed(1)}%</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
