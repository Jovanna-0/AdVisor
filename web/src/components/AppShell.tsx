"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Crosshair,
  GitBranch,
  LayoutDashboard,
  Menu,
  RotateCcw,
  Upload,
  Users,
  X,
} from "lucide-react";
import { AdVisorLogo } from "./AdVisorLogo";
import { useDataset } from "./DatasetProvider";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/personas", label: "Customer Personas", icon: Users },
  { href: "/associations", label: "Product Associations", icon: GitBranch },
  { href: "/campaigns", label: "Campaign Audiences", icon: Crosshair },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isCustom, customMeta, openUploadModal, resetToDefault } = useDataset();

  return (
    <div className="min-h-dvh bg-[var(--color-background)] text-[var(--color-foreground)] lg:flex">
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-e lg:border-[var(--color-border)] lg:bg-[var(--color-card)] lg:sticky lg:top-0 lg:h-dvh">
        <div className="flex items-center gap-3 border-b border-[var(--color-border)] px-5 py-4">
          <Link href="/" className="flex items-center gap-3">
            <AdVisorLogo size={36} className="shrink-0" />
            <p className="text-base font-extrabold tracking-tight text-[var(--color-heading)]">
              AdVisor
            </p>
          </Link>
        </div>

        <nav aria-label="Primary" className="flex-1 p-3">
          <ul className="space-y-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                      active
                        ? "bg-blue-50 text-[var(--color-primary)] font-semibold"
                        : "text-slate-700 hover:bg-slate-100 hover:text-slate-950"
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-1.5 start-0 w-1 rounded-e bg-[var(--color-primary)]"
                      />
                    )}
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active
                          ? "text-[var(--color-primary)]"
                          : "text-slate-500 group-hover:text-slate-800"
                      }`}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Upload CSV trigger */}
        <div className="border-t border-[var(--color-border)] p-4">
          <button
            type="button"
            onClick={openUploadModal}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-900"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Upload Your CSV</span>
          </button>
        </div>
      </aside>

      {/* Mobile header + collapsible navigation */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-card)]/95 px-4 py-3 backdrop-blur-xs lg:hidden">
          <Link href="/" className="flex items-center gap-2.5">
            <AdVisorLogo size={32} className="shrink-0" />
            <span className="text-base font-extrabold tracking-tight text-[var(--color-heading)]">
              AdVisor
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openUploadModal}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-blue-900"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-menu"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[var(--color-border)] text-slate-700 hover:bg-slate-100"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {mobileOpen && (
          <nav
            id="mobile-nav-menu"
            aria-label="Mobile primary"
            className="border-b border-[var(--color-border)] bg-[var(--color-card)] px-4 py-3 lg:hidden"
          >
            <ul className="space-y-1">
              {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        active
                          ? "bg-blue-50 text-[var(--color-primary)] font-semibold"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-1.5 start-0 w-1 rounded-e bg-[var(--color-primary)]"
                        />
                      )}
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}

        {/* Active custom CSV notification bar */}
        {isCustom && customMeta && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
              <p>
                Viewing live browser ML results for{" "}
                <span className="font-mono-num font-semibold">
                  {customMeta.filename}
                </span>{" "}
                ({customMeta.cleanedRows.toLocaleString()} cleaned events ·{" "}
                {customMeta.customers.toLocaleString()} customers ·{" "}
                {(customMeta.runtimeMs / 1000).toFixed(2)}s).
              </p>
              <button
                type="button"
                onClick={resetToDefault}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset to Default Dataset</span>
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
