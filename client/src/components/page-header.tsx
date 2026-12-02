import type { ReactNode } from "react";
import { Icon3D, type Icon3DName } from "@/components/icon-3d";
import { cn } from "@/lib/utils";

export type HeaderStat = {
  label: ReactNode;
  /** "primary" is the one headline number (Signal Blue); the rest stay quiet. */
  tone?: "primary" | "default";
  testId?: string;
};

// The one page-title pattern for the app. Two looks (Nov 2026, direction C):
//  - variant="band": a Capitol Navy band like Today's greeting, for the pages
//    where the work happens (Should I be worried?, News, Bills, Staff…).
//    Everything inside it renders with the dark tokens, so buttons, tabs and
//    selects passed as actions/children read correctly on navy.
//  - variant="default": the title on the canvas, with an optional 3D icon on a
//    raised tile, for reference and account pages (Sources, Settings, Help…).
// Keep descriptions to a single plain sentence. `stats` are the page's
// headline numbers as chips; leave them out while the data is loading rather
// than showing zeros.
export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  icon,
  stats,
  variant = "default",
  className = "",
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
  icon?: Icon3DName;
  stats?: HeaderStat[];
  variant?: "default" | "band";
  className?: string;
  /** Extra content under the title row, e.g. tabs or a filter line. */
  children?: ReactNode;
}) {
  const visibleStats = stats?.filter((s) => s.label !== null && s.label !== undefined && s.label !== false) ?? [];

  if (variant === "band") {
    // overflow-clip, not overflow-hidden: the glow pokes past the right edge,
    // and a hidden-overflow box still scrolls when a control inside it gets
    // focus, sliding the title out of view. A clipped box can't scroll.
    return (
      <div
        className={cn("ga-band dark relative mb-6 overflow-clip rounded-xl px-5 py-5 text-foreground sm:px-7 sm:py-6", className)}
        data-page-header="band"
      >
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#078ACB]/25 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <div className="min-w-0 flex-1">
            {eyebrow && (
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6CC3EE]">{eyebrow}</p>
            )}
            <h1 className="text-[26px] font-bold leading-tight tracking-tight text-white sm:text-[28px]" data-testid="text-page-title">
              {title}
            </h1>
            {description && <p className="mt-1 max-w-3xl text-sm text-white/75">{description}</p>}
            {visibleStats.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {visibleStats.map((s, i) => (
                  <span
                    key={i}
                    data-testid={s.testId}
                    className={
                      s.tone === "primary"
                        ? "rounded-full bg-[#078ACB] px-2.5 py-1 text-xs font-semibold text-white"
                        : "rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/85"
                    }
                  >
                    {s.label}
                  </span>
                ))}
              </div>
            )}
          </div>
          {(actions || icon) && (
            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-4">
              {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
              {icon && (
                <Icon3D
                  name={icon}
                  className="hidden h-16 w-16 drop-shadow-[0_10px_14px_rgba(0,0,0,0.35)] sm:block lg:h-[72px] lg:w-[72px]"
                />
              )}
            </div>
          )}
        </div>
        {children && <div className="relative mt-4">{children}</div>}
      </div>
    );
  }

  return (
    <div className={cn("mb-6", className)} data-page-header="default">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-4">
          {icon && (
            <span className="hidden h-14 w-14 shrink-0 place-items-center rounded-xl border bg-card shadow-sm sm:grid">
              <Icon3D name={icon} className="h-11 w-11" />
            </span>
          )}
          <div className="min-w-0">
            {eyebrow && (
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-primary">{eyebrow}</p>
            )}
            <h1 className="text-[26px] font-bold leading-tight tracking-tight text-foreground" data-testid="text-page-title">
              {title}
            </h1>
            {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {visibleStats.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {visibleStats.map((s, i) => (
            <span
              key={i}
              data-testid={s.testId}
              className={
                s.tone === "primary"
                  ? "rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"
                  : "rounded-full border bg-card px-2.5 py-1 text-xs font-semibold text-foreground/80"
              }
            >
              {s.label}
            </span>
          ))}
        </div>
      )}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

// A heading for a block of content on a page: bold label, optional count
// chip, a muted one-liner, and actions on the right.
export function SectionHeader({
  title,
  count,
  description,
  actions,
  className = "",
}: {
  title: ReactNode;
  count?: number | null;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2", className)}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-[17px] font-bold leading-tight tracking-tight text-foreground">
          {title}
          {typeof count === "number" && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold tabular-nums text-primary">
              {count.toLocaleString()}
            </span>
          )}
        </h2>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// Standard page frame: consistent max width and gutters for content pages.
export function PageShell({
  children,
  width = "wide",
  className = "",
}: {
  children: ReactNode;
  width?: "narrow" | "default" | "wide";
  className?: string;
}) {
  // Use the room, with breathing space: pages run wide, side padding grows
  // with the screen, and a 1600px cap keeps ultra-wide monitors readable.
  // "narrow" is for forms only.
  const max = width === "narrow" ? "max-w-5xl" : "max-w-[1600px]";
  return (
    <div className={`mx-auto w-full ${max} px-4 py-6 sm:px-6 lg:px-10 lg:py-8 xl:px-14 2xl:px-20 ${className}`}>
      {children}
    </div>
  );
}
