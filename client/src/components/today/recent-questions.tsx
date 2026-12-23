import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import type { Brief } from "@shared/schema";
import { CONCERN_LEVELS, stripCitations } from "@/components/briefs/concern-levels";
import { Panel, PanelHead, TEXT_LINK } from "@/components/workspace";

// "Should I be worried?" answers on Today: the firm's most recent questions
// with their bottom line. New ones are asked from the rail (ask-panel.tsx).
export function RecentQuestions() {
  const { user } = useAuth();
  const { data: briefs, isLoading } = useQuery<Brief[]>({
    queryKey: ["/api/briefs"],
    enabled: !!user,
    refetchInterval: (q) => ((q.state.data as Brief[] | undefined)?.some((b) => b.status === "generating") ? 5000 : false),
  });
  const recent = (briefs ?? []).slice(0, 3);
  if (isLoading) return null;

  return (
    <Panel testId="section-recent-questions">
      <PanelHead
        size="lg"
        title="Your latest questions"
        action={
          briefs && briefs.length > 3 ? (
            <Link href="/briefs" className={TEXT_LINK}>
              See all {briefs.length}
            </Link>
          ) : undefined
        }
      />
      {recent.length === 0 ? (
        <Link href="/briefs" className="block px-[19px] py-5 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
          Paste a headline, a link or a bill number and get a calm, cited answer in about a minute.
        </Link>
      ) : (
        <ul className="divide-y">
          {recent.map((b) => {
            const bl = b.content?.bottomLine;
            const meta = bl ? CONCERN_LEVELS[bl.level] : null;
            return (
              <li key={b.id}>
                <Link
                  href={`/briefs/${b.id}`}
                  className="group block px-[18px] py-[13px] -outline-offset-2 transition-colors hover:bg-muted/50"
                  data-testid={`link-recent-brief-${b.id}`}
                >
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    {b.status === "generating" ? (
                      <span className="inline-flex items-center gap-1.5 rounded bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                        <Loader2 className="h-3 w-3 animate-spin" /> Writing the answer…
                      </span>
                    ) : meta ? (
                      <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold ${meta.pill}`}>
                        <meta.icon className="h-3 w-3" aria-hidden />
                        {meta.label}
                      </span>
                    ) : null}
                    {b.updatedAt && (
                      <span className="text-[12px] text-muted-foreground">{formatDistanceToNow(new Date(b.updatedAt), { addSuffix: true })}</span>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[14px] font-semibold leading-snug group-hover:text-primary">{b.title}</p>
                  {bl && <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground">{stripCitations(bl.answer)}</p>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
