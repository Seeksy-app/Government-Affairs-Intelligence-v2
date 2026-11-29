import type { ReactNode } from "react";
import { Icon3D, type Icon3DName } from "@/components/icon-3d";

// The empty page a new firm sees in its first week (Nov 2026): a large 3D
// icon, a short title that says what the page will hold, one line on why it
// matters, the action, and a faint outline of what it looks like once filled.
// Use it only once data has loaded and is really empty, never while loading.
export function EmptyState({
  icon,
  title,
  description,
  action,
  preview = true,
  className = "",
  testId,
}: {
  icon: Icon3DName;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  /** Show the faint outline of three filled cards under the action. */
  preview?: boolean;
  className?: string;
  testId?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center rounded-xl border bg-card px-6 py-10 text-center shadow-sm sm:py-12 ${className}`}
      data-testid={testId}
    >
      <Icon3D name={icon} className="h-20 w-20 drop-shadow-[0_10px_14px_rgba(20,37,61,0.18)] sm:h-24 sm:w-24" />
      <h3 className="mt-4 text-lg font-bold tracking-tight text-foreground">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
      {preview && (
        <div aria-hidden className="mt-8 grid w-full max-w-md grid-cols-3 gap-2 opacity-60">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-10 rounded-md border border-dashed border-foreground/15" />
          ))}
        </div>
      )}
    </div>
  );
}
