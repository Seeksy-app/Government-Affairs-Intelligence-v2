import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** One frame for every Strategy tool: a navy header that holds the tools, then a warm white page. */
export function StrategyFrame({
  eyebrow,
  title,
  description,
  action,
  tools,
  active,
  onTool,
  header,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action: ReactNode;
  tools: { id: string; label: string; desc: string }[];
  active: string;
  onTool: (id: string) => void;
  /** Extra header content: the objective on the Map, the counts on the Pipeline. */
  header?: ReactNode;
  children: ReactNode;
}) {
  const room = "mx-auto w-full max-w-[1600px] px-[30px] max-[1100px]:px-[22px] max-[760px]:px-3";
  return (
    <div className="ga-ui ga-page ga-strategy min-h-full bg-background text-foreground">
      <header className="bg-[#14253D] text-white dark:border-b dark:bg-[#101d31]" data-testid="strategy-header">
        <div className={cn(room, "pt-5 max-[760px]:pt-4")}>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase leading-4 tracking-[1.5px] text-[#9fcdea]">{eyebrow}</p>
              <h1 className="ga-display mt-1 break-words !text-[31px] !tracking-[-0.8px] max-[760px]:!text-[26px]" data-testid="text-strategy-page-title">
                {title}
              </h1>
              <p className="mt-1 max-w-3xl text-[14px] text-[#cbd8e6]">{description}</p>
            </div>
            <div className="shrink-0">{action}</div>
          </div>
          {header}
          <nav className="mt-3 flex gap-6 overflow-x-auto overflow-y-hidden" aria-label="Strategy tools">
            {tools.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onTool(t.id)}
                aria-pressed={active === t.id}
                title={t.desc}
                className="shrink-0 whitespace-nowrap border-b-[3px] border-transparent px-0.5 pb-2 pt-2 text-[14px] font-semibold text-[#cbd8e6] transition-colors hover:text-white focus-visible:!-outline-offset-2 aria-pressed:border-[#6fc0ee] aria-pressed:text-white"
                data-testid={`button-view-${t.id}`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <div className={cn(room, "pb-12 pt-6 max-[760px]:pt-4")}>{children}</div>
    </div>
  );
}

/** Outline button for the navy header. */
export const ON_NAVY = "!border !border-white/40 bg-transparent text-[13px] text-white hover:bg-white/10 hover:text-white";
