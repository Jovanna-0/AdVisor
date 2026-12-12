"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  Search,
  X,
} from "lucide-react";
import type { AssociationRule } from "@/lib/types";

type SortKey = "lift" | "confidence" | "support" | "leverage";

function formatItem(code: string) {
  const leaf = code.split(".").pop() ?? code;
  return leaf.replace(/_/g, " ");
}

function normalizeText(value: string) {
  return value
    .toLowerCase()
    .replace(/[._]+/g, " ")
    .replace(/\bcartridge\b/g, "cartrige")
    .replace(/\s+/g, " ")
    .trim();
}

function itemMatchesTerms(code: string, terms: string[]) {
  if (terms.length === 0) return false;
  const hay = `${normalizeText(code)} ${normalizeText(formatItem(code))}`;
  return terms.some((term) => hay.includes(term));
}

export function SortableRulesTable({ rules }: { rules: AssociationRule[] }) {
  const captionId = useId();
  const listboxId = useId();
  const comboRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [minLift, setMinLift] = useState(1.2);
  const [sortKey, setSortKey] = useState<SortKey>("lift");
  const [sortDir, setSortDir] = useState<"ascending" | "descending">("descending");
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (comboRef.current && !comboRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  const availableCategories = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of rules) {
      for (const item of [...r.antecedents, ...r.consequents]) {
        const label = formatItem(item);
        if (!seen.has(label)) seen.set(label, item);
      }
    }
    return Array.from(seen.keys()).sort((a, b) => a.localeCompare(b));
  }, [rules]);

  const queryTerms = useMemo(() => {
    const typed = query
      .split(",")
      .map((part) => normalizeText(part))
      .filter(Boolean);
    const picked = selectedCategories.map((cat) => normalizeText(cat));
    return Array.from(new Set([...picked, ...typed]));
  }, [selectedCategories, query]);

  const filtered = useMemo(() => {
    const factor = sortDir === "ascending" ? 1 : -1;

    return rules
      .filter((r) => {
        if (r.lift < minLift) return false;
        if (queryTerms.length === 0) return true;
        const searchable = [...r.antecedents, ...r.consequents]
          .map((item) => `${normalizeText(item)} ${normalizeText(formatItem(item))}`)
          .join(" ");
        return queryTerms.every((term) => searchable.includes(term));
      })
      .sort((a, b) => factor * (a[sortKey] - b[sortKey]));
  }, [rules, queryTerms, minLift, sortKey, sortDir]);

  const handleSort = (col: SortKey, label: string) => {
    const nextDir =
      sortKey === col && sortDir === "descending" ? "ascending" : "descending";
    setSortKey(col);
    setSortDir(nextDir);
    setStatusMsg(`Sorted by ${label}, ${nextDir}, ${filtered.length} rules`);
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

  const dropdownOptions = useMemo(() => {
    const norm = normalizeText(query);
    if (!norm) return availableCategories;
    return availableCategories.filter((cat) =>
      normalizeText(cat).includes(norm)
    );
  }, [availableCategories, query]);

  const toggleCategory = (label: string) => {
    setSelectedCategories((prev) =>
      prev.includes(label) ? prev.filter((c) => c !== label) : [...prev, label]
    );
    setQuery("");
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  const clearAll = () => {
    setSelectedCategories([]);
    setQuery("");
    setDropdownOpen(false);
    setActiveIndex(-1);
  };

  const hasFilter = selectedCategories.length > 0 || query.trim().length > 0;

  return (
    <div className="space-y-3">
      {/* Filter and search toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div ref={comboRef} className="relative flex-1 max-w-lg">
          <label htmlFor="rules-search" className="sr-only">
            Filter association rules by category
          </label>
          <div
            onClick={() => {
              setDropdownOpen(true);
              inputRef.current?.focus();
            }}
            className="flex min-h-10 w-full cursor-text flex-wrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white py-1.5 ps-3 pe-14 text-sm text-slate-900 transition-shadow focus-within:border-[var(--color-primary)] focus-within:ring-2 focus-within:ring-blue-600/15"
          >
            <Search
              className="h-4 w-4 shrink-0 text-slate-400"
              aria-hidden="true"
            />
            {selectedCategories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-[var(--color-primary)]"
              >
                <span>{cat}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCategory(cat);
                  }}
                  aria-label={`Remove ${cat}`}
                  className="inline-flex cursor-pointer items-center justify-center rounded hover:bg-blue-200/60"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
            <input
              ref={inputRef}
              id="rules-search"
              type="text"
              role="combobox"
              aria-expanded={dropdownOpen}
              aria-controls={listboxId}
              aria-autocomplete="list"
              value={query}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
                setActiveIndex(-1);
              }}
              onKeyDown={(e) => {
                if (e.key === "Backspace" && !query && selectedCategories.length > 0) {
                  setSelectedCategories((prev) => prev.slice(0, -1));
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setDropdownOpen(true);
                  setActiveIndex((prev) =>
                    prev < dropdownOptions.length - 1 ? prev + 1 : 0
                  );
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setDropdownOpen(true);
                  setActiveIndex((prev) =>
                    prev > 0 ? prev - 1 : dropdownOptions.length - 1
                  );
                } else if (e.key === "Enter" && dropdownOpen && activeIndex >= 0) {
                  e.preventDefault();
                  toggleCategory(dropdownOptions[activeIndex]);
                } else if (e.key === "Escape") {
                  setDropdownOpen(false);
                  setActiveIndex(-1);
                }
              }}
              placeholder={
                selectedCategories.length > 0
                  ? "Add category..."
                  : "Filter by category..."
              }
              className="advisor-combo-input min-w-[110px] flex-1 bg-transparent py-0.5 text-sm text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <div className="absolute end-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
            {hasFilter && (
              <button
                type="button"
                onClick={clearAll}
                aria-label="Clear category filter"
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setDropdownOpen((prev) => !prev)}
              aria-label={
                dropdownOpen
                  ? "Close category dropdown"
                  : "Open category dropdown"
              }
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform ${
                  dropdownOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>
          </div>

          {dropdownOpen && (
            <ul
              id={listboxId}
              role="listbox"
              aria-multiselectable="true"
              aria-label="Categories"
              className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-[var(--color-border)] bg-white py-1 text-sm shadow-lg"
            >
              {selectedCategories.length > 0 && (
                <li className="border-b border-slate-100 pb-1 mb-1">
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      clearAll();
                    }}
                    className="flex w-full cursor-pointer items-center justify-between px-3 py-1.5 text-left text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                  >
                    <span>Clear all ({selectedCategories.length} selected)</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </li>
              )}
              {dropdownOptions.map((option, idx) => {
                const selected = selectedCategories.includes(option);
                const highlighted = idx === activeIndex;
                return (
                  <li key={option} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        toggleCategory(option);
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                        highlighted
                          ? "bg-blue-50 text-[var(--color-primary)]"
                          : selected
                            ? "bg-blue-50/70 font-semibold text-[var(--color-primary)]"
                            : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span>{option}</span>
                      {selected && (
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                );
              })}
              {dropdownOptions.length === 0 && (
                <li className="px-3 py-2 text-xs text-slate-400">
                  No matching categories
                </li>
              )}
            </ul>
          )}
        </div>

        <div className="flex items-center gap-3">
          <label
            htmlFor="min-lift-slider"
            className="text-xs font-medium text-slate-600 whitespace-nowrap"
          >
            Min Lift:{" "}
            <span className="font-mono-num font-semibold text-slate-900">
              {minLift.toFixed(1)}×
            </span>
          </label>
          <input
            id="min-lift-slider"
            type="range"
            min={1.2}
            max={10}
            step={0.2}
            value={minLift}
            onChange={(e) => setMinLift(Number(e.target.value))}
            className="w-32 accent-[var(--color-primary)] cursor-pointer"
          />
          <span className="font-mono-num text-xs text-slate-500 whitespace-nowrap">
            {filtered.length} of {rules.length} rules
          </span>
        </div>
      </div>

      {/* Single visually hidden live status for sort announcements */}
      <p role="status" className="sr-status">
        {statusMsg}
      </p>

      {/* Keyboard-scrollable table region with sticky header */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-scroll-region max-h-[460px]"
      >
        <table className="min-w-[680px] text-left text-sm">
          <caption id={captionId} className="sr-only">
            Top product association rules sorted by lift, confidence, support, and leverage
          </caption>
          <thead>
            <tr className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              <th scope="col" className="px-4 py-3">
                If Customer Views / Buys
              </th>
              <th scope="col" className="px-4 py-3">
                Recommend
              </th>
              {(
                [
                  ["lift", "Lift"],
                  ["confidence", "Confidence"],
                  ["support", "Support"],
                  ["leverage", "Leverage"],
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
            {filtered.map((rule, idx) => (
              <tr
                key={`${rule.antecedents.join(",")}-${rule.consequents.join(",")}-${idx}`}
                className="transition-colors hover:bg-blue-50/40"
              >
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    {rule.antecedents.map((item) => {
                      const matched = itemMatchesTerms(item, queryTerms);
                      return (
                        <span
                          key={item}
                          title={item}
                          className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium border ${
                            matched
                              ? "border-[var(--color-primary)] bg-blue-100 font-semibold text-[var(--color-primary)]"
                              : "border-blue-100 bg-blue-50 text-[var(--color-primary)]"
                          }`}
                        >
                          {formatItem(item)}
                        </span>
                      );
                    })}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    {rule.consequents.map((item) => {
                      const matched = itemMatchesTerms(item, queryTerms);
                      return (
                        <span
                          key={item}
                          title={item}
                          className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium border ${
                            matched
                              ? "border-amber-500 bg-amber-100 font-semibold text-amber-950"
                              : "border-amber-200 bg-amber-50 text-amber-900"
                          }`}
                        >
                          {formatItem(item)}
                        </span>
                      );
                    })}
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-mono-num font-semibold text-slate-900">
                  {rule.lift.toFixed(2)}×
                </td>
                <td className="px-4 py-3 text-right font-mono-num text-slate-700">
                  {(rule.confidence * 100).toFixed(1)}%
                </td>
                <td className="px-4 py-3 text-right font-mono-num text-slate-600">
                  {(rule.support * 100).toFixed(2)}%
                </td>
                <td className="px-4 py-3 text-right font-mono-num text-slate-600">
                  {rule.leverage.toFixed(4)}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-sm text-slate-500"
                >
                  No association rules match the current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
