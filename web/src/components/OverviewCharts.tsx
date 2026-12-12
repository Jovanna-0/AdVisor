"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TopCategoryItem } from "@/lib/types";

const BAR_COLORS = [
  "#1E40AF",
  "#2563EB",
  "#3B82F6",
  "#0284C7",
  "#0D9488",
  "#D97706",
  "#6366F1",
  "#475569",
];

export function TopCategoriesChart({ data }: { data: TopCategoryItem[] }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
          <XAxis
            type="number"
            tickFormatter={(v) => `${(Number(v) / 1000).toFixed(0)}k`}
            tick={{ fontSize: 12, fill: "#475569" }}
            axisLine={{ stroke: "#CBD5E1" }}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={108}
            tick={{ fontSize: 12, fill: "#0F172A", fontWeight: 500 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: "#F1F5F9" }}
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#DBEAFE",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            formatter={(value: number, _name, item) => [
              `${value.toLocaleString()} customers (${item.payload.share_pct}%)`,
              "Preferred Category",
            ]}
          />
          <Bar dataKey="customer_count" radius={[0, 6, 6, 0]} maxBarSize={26}>
            {data.map((entry, idx) => (
              <Cell
                key={entry.category}
                fill={BAR_COLORS[idx % BAR_COLORS.length]}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
