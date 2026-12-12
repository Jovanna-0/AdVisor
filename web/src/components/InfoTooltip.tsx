"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CircleHelp } from "lucide-react";

let polyfillsInitialized = false;

function ensureTooltipPolyfills(): void {
  if (polyfillsInitialized || typeof window === "undefined") {
    return;
  }
  polyfillsInitialized = true;

  void (async () => {
    const hasNativePopover = Object.hasOwn(HTMLElement.prototype, "popover");
    if (!hasNativePopover) {
      await import("@oddbird/popover-polyfill");
    } else {
      // Fall back toggletips from hint -> auto in browsers with popover but no hint support
      const probe = document.createElement("div");
      probe.popover = "hint";
      if (probe.popover !== "hint") {
        document.addEventListener(
          "beforetoggle",
          (event) => {
            const target = event.target as HTMLElement | null;
            const toggleEvent = event as ToggleEvent;
            if (
              target &&
              toggleEvent.newState === "open" &&
              target.getAttribute("popover") === "hint" &&
              target.id &&
              document.querySelector(
                `[popovertarget="${CSS.escape(target.id)}"]`
              )
            ) {
              target.popover = "auto";
            }
          },
          true
        );
      }
    }

    if (!("interestForElement" in HTMLButtonElement.prototype)) {
      await import("interestfor");
    }
  })();
}

interface InfoTooltipProps {
  label: string;
  content: React.ReactNode;
  showTitle?: boolean;
  size?: "sm" | "md";
}

export function InfoTooltip({
  label,
  content,
  showTitle = false,
  size = "md",
}: InfoTooltipProps) {
  const reactId = useId();
  const tooltipId = `info-tip-${reactId.replace(/:/g, "")}`;
  const popoverRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    ensureTooltipPolyfills();
  }, []);

  useEffect(() => {
    const popover = popoverRef.current;
    if (!popover) return;

    const handleToggle = () => {
      setIsOpen(popover.matches(":popover-open"));
    };

    popover.addEventListener("toggle", handleToggle);
    return () => {
      popover.removeEventListener("toggle", handleToggle);
    };
  }, []);

  const iconClass = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";

  return (
    <span className="inline-flex shrink-0 items-center">
      <button
        type="button"
        popoverTarget={tooltipId}
        popoverTargetAction="show"
        aria-label={`About ${label}`}
        aria-expanded={isOpen}
        className="advisor-toggletip-trigger inline-flex cursor-pointer items-center justify-center rounded-full p-0.5 text-slate-400 transition-colors hover:text-[var(--color-primary)] focus-visible:text-[var(--color-primary)]"
        {...({ interestfor: tooltipId } as Record<string, string>)}
      >
        <CircleHelp className={iconClass} aria-hidden="true" />
      </button>
      <div
        ref={popoverRef}
        id={tooltipId}
        popover="hint"
        role="tooltip"
        className="advisor-toggletip"
      >
        {showTitle && (
          <p className="mb-1 font-semibold text-[var(--color-heading)]">
            {label}
          </p>
        )}
        <p className="text-slate-600">{content}</p>
      </div>
    </span>
  );
}
