"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";
import type { PipelineBundle } from "@/lib/ml/runPipeline";

const STAGE_LABELS = [
  "Preprocessing & Cleaning",
  "Feature Scaling & Baskets",
  "K-Means, Agglomerative & PCA",
  "Apriori & FP-Growth Rules",
  "Random Forest Propensity",
  "Building Dashboard Views",
];

function generateSampleCsv(): string {
  const catalog = [
    { cat: "computers.components.videocards", price: 360, brands: ["asus", "msi", "gigabyte"] },
    { cat: "computers.components.cpu", price: 270, brands: ["amd", "intel"] },
    { cat: "computers.components.motherboard", price: 185, brands: ["asus", "msi", "asrock"] },
    { cat: "computers.components.power_supply", price: 95, brands: ["corsair", "seasonic"] },
    { cat: "computers.peripherals.printer", price: 145, brands: ["hp", "canon", "epson"] },
    { cat: "stationery.cartrige", price: 28, brands: ["hp", "canon", "cactus"] },
    { cat: "computers.notebook", price: 620, brands: ["lenovo", "asus", "acer"] },
    { cat: "computers.peripherals.mouse", price: 34, brands: ["logitech", "razer"] },
    { cat: "electronics.telephone", price: 220, brands: ["samsung", "xiaomi", "apple"] },
    { cat: "electronics.audio.headphone", price: 48, brands: ["sony", "jbl", "samsung"] },
    { cat: "electronics.video.tv", price: 480, brands: ["lg", "samsung", "sony"] },
  ] as const;

  // Realistic companion category pairings for cross-sell association rules
  const companionMap: Record<number, number[]> = {
    0: [1, 2, 3], // videocards -> cpu, motherboard, power_supply
    1: [2, 0, 3], // cpu -> motherboard, videocards, power_supply
    2: [1, 3, 0], // motherboard -> cpu, power_supply, videocards
    3: [2, 0],    // power_supply -> motherboard, videocards
    4: [5],       // printer -> cartrige
    5: [4],       // cartrige -> printer
    6: [7, 9],    // notebook -> mouse, headphone
    7: [6],       // mouse -> notebook
    8: [9],       // telephone -> headphone
    9: [8, 6],    // headphone -> telephone, notebook
    10: [9],      // tv -> headphone
  };

  const lines = [
    "event_time,event_type,product_id,category_code,brand,price,user_id,user_session",
  ];
  let ts = Date.UTC(2024, 9, 1, 9, 0, 0);

  const pushEvent = (
    eventType: "view" | "cart" | "purchase",
    catIdx: number,
    variant: number,
    uid: string,
    sid: string
  ) => {
    const item = catalog[catIdx];
    const brand = item.brands[variant % item.brands.length];
    const price = (item.price * (0.88 + (variant % 6) * 0.05)).toFixed(2);
    const productId = 10000 + catIdx * 100 + (variant % 25);
    ts += 14000 + (variant % 5) * 4000;
    lines.push(
      `${new Date(ts).toISOString()},${eventType},${productId},${item.cat},${brand},${price},${uid},${sid}`
    );
  };

  // 360 synthetic shoppers spanning Top Spenders, Quick Buyers, Premium Browsers, and Casual Browsers
  for (let u = 1; u <= 360; u++) {
    const uid = `900000000000000${String(u).padStart(4, "0")}`;
    const mod = u % 20;

    // ~10% Top Spenders, ~15% Quick Buyers, ~35% Premium Browsers, ~40% Casual Browsers
    const tier =
      mod < 2
        ? "top_spender"
        : mod < 5
          ? "quick_buyer"
          : mod < 12
            ? "premium_browser"
            : "casual_browser";

    if (tier === "top_spender") {
      const sessions = 3 + (u % 3); // 3-5 sessions
      const primaryCat = u % 3 === 0 ? 0 : u % 3 === 1 ? 6 : 1; // videocards, notebook, cpu
      for (let s = 1; s <= sessions; s++) {
        const sid = `sess_${u}_${s}`;
        const companions = companionMap[primaryCat];
        const compCat = companions[(u + s) % companions.length];

        // Browse primary and companion items
        const views = 3 + ((u + s) % 3);
        for (let v = 0; v < views; v++) {
          pushEvent("view", primaryCat, u + s + v, uid, sid);
        }
        pushEvent("view", compCat, u + s, uid, sid);

        // Cart and purchase in most sessions, plus occasional abandoned companion cart
        pushEvent("cart", primaryCat, u + s, uid, sid);
        if (s !== 2) {
          pushEvent("purchase", primaryCat, u + s, uid, sid);
        }
        if (s % 2 === 1) {
          pushEvent("cart", compCat, u + s, uid, sid);
          if (s === 1 || u % 2 === 0) {
            pushEvent("purchase", compCat, u + s, uid, sid);
          }
        }
      }
    } else if (tier === "quick_buyer") {
      const sessions = 1 + (u % 2); // 1-2 sessions
      const buyerCats = [4, 5, 8, 2, 3, 7, 9];
      const primaryCat = buyerCats[u % buyerCats.length];
      const companions = companionMap[primaryCat];
      const compCat = companions[u % companions.length];

      for (let s = 1; s <= sessions; s++) {
        const sid = `sess_${u}_${s}`;
        pushEvent("view", primaryCat, u + s, uid, sid);
        if ((u + s) % 2 === 0) {
          pushEvent("view", primaryCat, u + s + 1, uid, sid);
        }
        if (u % 3 !== 0) {
          pushEvent("view", compCat, u + s, uid, sid);
        }
        if (s === sessions) {
          pushEvent("cart", primaryCat, u + s, uid, sid);
          pushEvent("purchase", primaryCat, u + s, uid, sid);
          if (u % 4 === 0) {
            pushEvent("cart", compCat, u + s, uid, sid);
            pushEvent("purchase", compCat, u + s, uid, sid);
          }
        }
      }
    } else if (tier === "premium_browser") {
      // High-price items; some show high view/session intent (for retargeting) and some abandon carts
      const highIntentViewOnly = u % 5 === 0;
      const sessions = highIntentViewOnly ? 3 : 1 + (u % 2);
      const premiumCats = [0, 1, 6, 10, 2]; // videocards, cpu, notebook, tv, motherboard
      const primaryCat = premiumCats[u % premiumCats.length];
      const companions = companionMap[primaryCat];
      const compCat = companions[u % companions.length];

      for (let s = 1; s <= sessions; s++) {
        const sid = `sess_${u}_${s}`;
        const views = highIntentViewOnly ? 4 : 2 + ((u + s) % 2);
        for (let v = 0; v < views; v++) {
          pushEvent("view", primaryCat, u + s + v, uid, sid);
        }
        if (u % 3 !== 0) {
          pushEvent("view", compCat, u + s, uid, sid);
        }
        // ~30% of non-retargeting premium browsers abandon an item in cart
        if (!highIntentViewOnly && s === sessions && u % 3 === 1) {
          pushEvent("cart", primaryCat, u + s, uid, sid);
        }
      }
    } else {
      // Casual browsers on lower-priced categories with occasional abandoned carts
      const casualCats = [5, 7, 9, 4, 8, 3]; // cartrige, mouse, headphone, printer, telephone, power_supply
      const primaryCat = casualCats[u % casualCats.length];
      const companions = companionMap[primaryCat];
      const compCat = companions[u % companions.length];
      const sid = `sess_${u}_1`;

      const views = 2 + (u % 2);
      for (let v = 0; v < views; v++) {
        pushEvent("view", primaryCat, u + v, uid, sid);
      }
      if (u % 2 === 0) {
        pushEvent("view", compCat, u, uid, sid);
      }
      if (u % 7 === 0) {
        pushEvent("cart", primaryCat, u, uid, sid);
      }
    }
  }
  return lines.join("\n");
}

function downloadSampleCsv() {
  const csv = generateSampleCsv();
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "advisor_sample_events.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export function UploadCsvModal({
  open,
  onClose,
  onComplete,
}: {
  open: boolean;
  onClose: () => void;
  onComplete: (bundle: PipelineBundle) => void;
}) {
  const titleId = useId();
  const progressId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const pressedOutsideRef = useRef(false);

  const [dragging, setDragging] = useState(false);
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState(0);
  const [percent, setPercent] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);

  // Synchronize React `open` state with native <dialog>.showModal()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Clean up any running worker on unmount
  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const cancelAndClose = () => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setRunning(false);
    setErrorMsg(null);
    onClose();
  };

  const handleFile = (file: File) => {
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
      setErrorMsg("Please select a valid .csv file.");
      return;
    }

    setErrorMsg(null);
    setSelectedFile(`${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
    setRunning(true);
    setStage(1);
    setPercent(5);
    setStatusMessage("Starting ML Web Worker...");

    workerRef.current?.terminate();
    const worker = new Worker(
      new URL("../workers/pipeline.worker.ts", import.meta.url),
      { type: "module" }
    );
    workerRef.current = worker;

    worker.onmessage = (
      event: MessageEvent<
        | { type: "progress"; stage: number; percent: number; message: string }
        | { type: "done"; result: PipelineBundle }
        | { type: "error"; message: string }
      >
    ) => {
      const data = event.data;
      if (data.type === "progress") {
        setStage(data.stage);
        setPercent(data.percent);
        setStatusMessage(data.message);
      } else if (data.type === "done") {
        worker.terminate();
        workerRef.current = null;
        setRunning(false);
        onComplete(data.result);
      } else if (data.type === "error") {
        worker.terminate();
        workerRef.current = null;
        setRunning(false);
        setErrorMsg(data.message);
      }
    };

    worker.onerror = (err) => {
      worker.terminate();
      workerRef.current = null;
      setRunning(false);
      setErrorMsg(err.message || "Worker encountered an unexpected error.");
    };

    worker.postMessage({ file });
  };

  const isPointerOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const r = dialog.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="advisor-dialog"
      onCancel={(e) => {
        e.preventDefault();
        cancelAndClose();
      }}
      onPointerDown={(e) => {
        pressedOutsideRef.current = isPointerOutside(e);
      }}
      onPointerUp={(e) => {
        if (!running && pressedOutsideRef.current && isPointerOutside(e)) {
          cancelAndClose();
        }
        pressedOutsideRef.current = false;
      }}
    >
      <div className="p-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[var(--color-primary)]">
              <Upload className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2
              id={titleId}
              className="text-lg font-bold tracking-tight text-[var(--color-heading)]"
            >
              Upload Your CSV
            </h2>
          </div>

          <button
            type="button"
            onClick={cancelAndClose}
            aria-label="Close upload dialog"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Upload Dropzone or Live Progress */}
        {!running ? (
          <div className="mt-5 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleFile(file);
              }}
              className={`rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors ${
                dragging
                  ? "border-[var(--color-primary)] bg-blue-50/70"
                  : "border-slate-200 bg-slate-50/60 hover:border-blue-300"
              }`}
            >
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-[var(--color-primary)]">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Drop your CSV file here
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                  e.target.value = "";
                }}
              />

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  autoFocus
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-900"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Choose CSV File</span>
                </button>
                <button
                  type="button"
                  onClick={downloadSampleCsv}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sample CSV</span>
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-xs">
              <p className="font-semibold text-slate-800">CSV Columns</p>

              <div className="mt-2.5 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="w-16 shrink-0 text-[11px] font-medium text-slate-500">
                    Required
                  </span>
                  {["user_id", "event_type", "price"].map((col) => (
                    <code
                      key={col}
                      className="rounded-md border border-blue-200/80 bg-blue-50 px-2 py-0.5 font-mono-num text-[11px] font-medium text-[var(--color-primary)]"
                    >
                      {col}
                    </code>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="w-16 shrink-0 text-[11px] font-medium text-slate-500">
                    Optional
                  </span>
                  {["category_code", "product_id", "event_time", "user_session"].map(
                    (col) => (
                      <code
                        key={col}
                        className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono-num text-[11px] text-slate-600"
                      >
                        {col}
                      </code>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor={progressId}
                  className="font-semibold text-[var(--color-heading)]"
                >
                  Stage {stage} of 6 · {selectedFile}
                </label>
                <span className="font-mono-num font-bold text-[var(--color-primary)]">
                  {percent}%
                </span>
              </div>
              <progress
                id={progressId}
                max={100}
                value={percent}
                className="advisor-progress mt-2.5"
              />
              <p role="status" className="mt-2 text-xs text-slate-600">
                {statusMessage}
              </p>
            </div>

            <ol className="space-y-1.5 text-xs">
              {STAGE_LABELS.map((label, idx) => {
                const stepNum = idx + 1;
                const done = stage > stepNum || percent === 100;
                const active = stage === stepNum && percent < 100;
                return (
                  <li
                    key={label}
                    className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 ${
                      active
                        ? "bg-blue-50 font-semibold text-[var(--color-primary)]"
                        : done
                          ? "text-emerald-700"
                          : "text-slate-400"
                    }`}
                  >
                    <CheckCircle2
                      className={`h-3.5 w-3.5 shrink-0 ${
                        done
                          ? "text-emerald-600"
                          : active
                            ? "text-[var(--color-primary)]"
                            : "text-slate-300"
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {stepNum}. {label}
                    </span>
                  </li>
                );
              })}
            </ol>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={cancelAndClose}
                className="cursor-pointer rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel Run
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
