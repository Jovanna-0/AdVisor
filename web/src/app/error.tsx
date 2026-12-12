"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-rose-200 bg-white p-6 text-center shadow-xs">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="mt-3 text-lg font-bold text-slate-900">
        Unable to load dashboard view
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        {error.message || "Make sure ml_pipeline/main.py has exported the JSON files to web/public/data/."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        <span>Try again</span>
      </button>
    </div>
  );
}
