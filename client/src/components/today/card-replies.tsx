import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Check, MessageCircleQuestion } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Panel, PanelHead } from "@/components/workspace";

interface UnseenReply {
  id: string;
  cardId: string;
  kind: "ack" | "question";
  name: string | null;
  message: string | null;
  createdAt: string | null;
  title: string;
}

// New client replies to shared cards, at the top of Today until opened.
export function CardReplies() {
  const { user } = useAuth();
  const { data } = useQuery<UnseenReply[]>({
    queryKey: ["/api/cards/replies/unseen"],
    enabled: !!user,
    refetchInterval: 2 * 60 * 1000,
    retry: false,
  });
  if (!data?.length) return null;
  return (
    <Panel testId="section-card-replies" className="border-primary/40">
      <PanelHead title="Client replies" />
      <ul className="space-y-2.5 px-[17px] py-[14px]">
        {data.slice(0, 4).map((r) => (
          <li key={r.id}>
            <Link href={`/cards/${r.cardId}`} className="group flex items-start gap-2.5 text-[13px]">
              {r.kind === "question" ? (
                <MessageCircleQuestion className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              ) : (
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <span className="min-w-0">
                <span className="font-semibold">{r.name || "Your client"}</span>{" "}
                {r.kind === "question" ? "asked about" : "read"}{" "}
                <span className="font-medium group-hover:text-primary group-hover:underline">{r.title}</span>
                {r.message && <span className="block truncate text-muted-foreground">“{r.message}”</span>}
                <span className="block text-xs text-muted-foreground">{r.createdAt ? formatDistanceToNow(new Date(r.createdAt), { addSuffix: true }) : ""}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
