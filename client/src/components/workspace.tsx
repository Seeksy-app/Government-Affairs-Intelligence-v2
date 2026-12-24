import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// The page frame for Today and Strategy: status strip, serif title, then
// outlined white panels. Tokens and fonts come from .ga-ui in index.css, so
// pages built on components/page-header.tsx are unaffected.

export const TEXT_LINK = "whitespace-nowrap text-[12px] font-semibold text-primary hover:underline";

export function WorkspacePage({ children }: { children: ReactNode }) {
  return (
    <div className="ga-ui ga-page min-h-full bg-background text-foreground">
      <div className="mx-auto w-full max-w-[1500px] px-[30px] pb-10 pt-[25px] max-[1100px]:p-[22px] max-[760px]:px-3 max-[760px]:py-4">
        {children}
      </div>
    </div>
  );
}

/** The quiet line above the title: context on the left, live status on the right. */
export function StatusStrip({ children, status }: { children: ReactNode; status?: ReactNode }) {
  return (
    <div className="mb-[19px] flex items-start justify-between gap-x-6 gap-y-1 text-[12px] text-muted-foreground max-[760px]:flex-col">
      <p className="min-w-0 font-medium">{children}</p>
      {status}
    </div>
  );
}

export function PageTitle({
  eyebrow,
  title,
  description,
  action,
  testId,
}: {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  testId: string;
}) {
  return (
    <div className="mb-[18px] flex items-end justify-between gap-4 max-[760px]:flex-col max-[760px]:items-start">
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase leading-4 tracking-[1.5px] text-primary">{eyebrow}</p>
        <h1 className="ga-display mb-[7px] mt-[5px] break-words" data-testid={testId}>
          {title}
        </h1>
        {description && <p className="max-w-3xl text-[14px] text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Panel({ children, className, testId }: { children: ReactNode; className?: string; testId?: string }) {
  return (
    <section className={cn("overflow-hidden rounded-lg border bg-card text-card-foreground", className)} data-testid={testId}>
      {children}
    </section>
  );
}

export function PanelHead({
  title,
  description,
  action,
  size = "sm",
  headingId,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  /** "lg" for the main column, "sm" for the rail. */
  size?: "sm" | "lg";
  /** Lets a link elsewhere on the page move focus to this heading. */
  headingId?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3 border-b py-[15px]", size === "lg" ? "px-[19px]" : "px-[17px]")}>
      <div className="min-w-0">
        <h2 id={headingId} tabIndex={headingId ? -1 : undefined} className={cn("font-bold leading-tight", size === "lg" ? "text-[18px] tracking-[-0.3px]" : "text-[16px] tracking-[-0.2px]")}>
          {title}
        </h2>
        {description && <p className="mt-1 text-[12px] text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}
