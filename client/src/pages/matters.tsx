import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowRight,
  Clock,
  FileText,
  FolderOpen,
  Globe,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EmptyState } from "@/components/empty-state";
import { PageHeader, PageShell, type HeaderStat } from "@/components/page-header";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { friendlyError } from "@/lib/api-errors";
import type { Matter } from "@shared/schema";

// GET /api/matters adds these per project (older servers may not).
type MatterRow = Matter & {
  docCount?: number;
  conversationCount?: number;
  lastActivityAt?: string | null;
};
type Sort = "recent" | "name";

const CHIP =
  "rounded-md px-3 py-1 text-sm font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm";

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const lastActive = (m: MatterRow) => m.lastActivityAt ?? m.updatedAt ?? m.createdAt ?? null;
const ago = (d: Date | string | null | undefined) => (d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : null);

export default function MattersPage() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [createOpen, setCreateOpen] = useState(false);
  const [draft, setDraft] = useState({ name: "", description: "" });
  const [searchText, setSearchText] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const [pendingDelete, setPendingDelete] = useState<MatterRow | null>(null);

  const { data: matters, isLoading, isError, refetch, isFetching } = useQuery<MatterRow[]>({
    queryKey: ["/api/matters"],
  });

  const createMatter = useMutation({
    mutationFn: async (data: { name: string; description?: string }) => {
      const res = await apiRequest("POST", "/api/matters", data);
      return (await res.json()) as Matter;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["/api/matters"] });
      setCreateOpen(false);
      setDraft({ name: "", description: "" });
      toast({ title: "Project created" });
      if (created?.id) navigate(`/matters/${created.id}`);
    },
    onError: (err: Error) => {
      toast({ title: "Couldn't create the project", description: friendlyError(err), variant: "destructive" });
    },
  });

  const deleteMatter = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/matters/${id}`),
    onSuccess: (_res, id) => {
      queryClient.setQueryData<MatterRow[]>(["/api/matters"], (old) => old?.filter((m) => m.id !== id));
      queryClient.invalidateQueries({ queryKey: ["/api/matters"] });
      setPendingDelete(null);
      toast({ title: "Project deleted" });
    },
    onError: (err: Error) => {
      toast({ title: "Couldn't delete the project", description: friendlyError(err), variant: "destructive" });
    },
  });

  const totals = useMemo(() => {
    const list = matters ?? [];
    return {
      projects: list.length,
      docs: list.reduce((n, m) => n + (m.docCount ?? 0), 0),
      convs: list.reduce((n, m) => n + (m.conversationCount ?? 0), 0),
      hasCounts: list.some((m) => typeof m.docCount === "number"),
    };
  }, [matters]);

  const q = searchText.trim().toLowerCase();
  const visible = useMemo(() => {
    const list = (matters ?? []).filter(
      (m) => !q || m.name.toLowerCase().includes(q) || (m.description?.toLowerCase().includes(q) ?? false),
    );
    return [...list].sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : new Date(lastActive(b) ?? 0).getTime() - new Date(lastActive(a) ?? 0).getTime(),
    );
  }, [matters, q, sort]);

  const stats = (
    [
      matters ? { label: plural(totals.projects, "project"), tone: "primary", testId: "stat-projects" } : null,
      matters && totals.hasCounts && totals.projects > 0 ? { label: plural(totals.docs, "document"), testId: "stat-documents" } : null,
      matters && totals.hasCounts && totals.projects > 0
        ? { label: plural(totals.convs, "conversation"), testId: "stat-conversations" }
        : null,
    ] as (HeaderStat | null)[]
  ).filter((x): x is HeaderStat => x !== null);

  const hasProjects = !!matters && matters.length > 0;
  const submitDraft = () => {
    const name = draft.name.trim();
    if (!name || createMatter.isPending) return;
    createMatter.mutate({ name, description: draft.description.trim() || undefined });
  };

  const main = isLoading ? (
    <ProjectGridSkeleton />
  ) : isError ? (
    <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-10 text-center shadow-sm" role="alert">
      <p className="text-base font-semibold text-foreground">We couldn't load your research projects</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">This is usually a brief hiccup on our side. Try again in a moment.</p>
      <Button variant="outline" className="mt-4" onClick={() => refetch()} disabled={isFetching} data-testid="button-retry-matters">
        <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
        Try again
      </Button>
    </div>
  ) : !hasProjects ? (
    <EmptyState
      icon="research"
      title="Keep each client issue in one place"
      description="A research project holds the pages, videos and web research for one client issue. Ask questions and the answers draw on everything you've saved."
      action={
        <Button onClick={() => setCreateOpen(true)} data-testid="button-create-first-matter">
          <Plus className="mr-2 h-4 w-4" />
          New project
        </Button>
      }
      testId="empty-matters"
    />
  ) : (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search projects by name or description"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="bg-card pl-9 pr-9"
            aria-label="Search projects"
            data-testid="input-search-matters"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {matters.length > 1 && (
          <div className="flex items-center gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Sort projects">
            <button type="button" className={CHIP} aria-pressed={sort === "recent"} onClick={() => setSort("recent")}>
              Recently active
            </button>
            <button type="button" className={CHIP} aria-pressed={sort === "name"} onClick={() => setSort("name")}>
              A–Z
            </button>
          </div>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-10 text-center shadow-sm" data-testid="no-match-matters">
          <p className="text-base font-semibold text-foreground">Nothing matches</p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">No project name or description mentions "{searchText.trim()}".</p>
          <Button variant="outline" className="mt-4" onClick={() => setSearchText("")}>
            See all projects
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,22rem),1fr))]" data-testid="matters-grid">
          {visible.map((m) => (
            <ProjectTile key={m.id} matter={m} onDelete={() => setPendingDelete(m)} />
          ))}
        </div>
      )}
    </div>
  );

  return (
    <PageShell>
      <PageHeader
        variant="band"
        icon="research"
        eyebrow="Reach"
        title="Research Projects"
        description="Keep the pages, videos and research for each client issue in one place, then ask questions across all of it."
        stats={stats}
        actions={
          <Button onClick={() => setCreateOpen(true)} data-testid="button-create-matter">
            <Plus className="mr-2 h-4 w-4" />
            New project
          </Button>
        }
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">{main}</div>
        <HowItWorks />
      </div>

      <Dialog open={createOpen} onOpenChange={(o) => !createMatter.isPending && setCreateOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New research project</DialogTitle>
            <DialogDescription>One project per client issue works best. You can add links and research once it's created.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitDraft();
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="matter-name">Project name</Label>
              <Input
                id="matter-name"
                data-testid="input-matter-name"
                placeholder="e.g., Acme Health: Medicare telehealth extension"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                maxLength={200}
                required
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="matter-description">What is it about? (optional)</Label>
              <Textarea
                id="matter-description"
                data-testid="input-matter-description"
                placeholder="The issue, the client's goal, and anything the team should keep in mind."
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                rows={3}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={createMatter.isPending}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMatter.isPending || !draft.name.trim()} data-testid="button-submit-matter">
                {createMatter.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {createMatter.isPending ? "Creating…" : "Create project"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && !deleteMatter.isPending && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {pendingDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete && typeof pendingDelete.docCount === "number"
                ? `This removes the project with its ${plural(pendingDelete.docCount, "document")} and ${plural(
                    pendingDelete.conversationCount ?? 0,
                    "conversation",
                  )}, for everyone at your firm. It can't be undone.`
                : "This removes the project with its documents and conversations, for everyone at your firm. It can't be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMatter.isPending}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteMatter.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (pendingDelete) deleteMatter.mutate(pendingDelete.id);
              }}
              data-testid="button-confirm-delete-matter"
            >
              {deleteMatter.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete project
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}

function ProjectTile({ matter: m, onDelete }: { matter: MatterRow; onDelete: () => void }) {
  const active = ago(lastActive(m));
  const archived = m.status && m.status !== "active";
  return (
    <div
      className="group relative flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md"
      data-testid={`card-matter-${m.id}`}
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#14253D] to-[#078ACB]" />
      <div className="flex flex-1 flex-col p-5 pt-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#078ACB]/10 text-[#078ACB]">
            <FolderOpen className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <Link
              href={`/matters/${m.id}`}
              className="line-clamp-2 text-base font-bold leading-snug tracking-tight text-foreground after:absolute after:inset-0 hover:text-[#078ACB] focus-visible:outline-none"
              data-testid={`link-matter-${m.id}`}
            >
              {m.name}
            </Link>
            {active && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3 w-3" />
                Active {active}
              </p>
            )}
          </div>
          {archived && (
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold capitalize text-muted-foreground">
              {m.status}
            </span>
          )}
        </div>

        <p className={`mt-3 line-clamp-2 text-sm ${m.description ? "text-muted-foreground" : "italic text-muted-foreground/70"}`}>
          {m.description || "No description yet."}
        </p>

        <div className="min-h-4 flex-1" />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t pt-3">
          {typeof m.docCount === "number" ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5" data-testid={`text-matter-docs-${m.id}`}>
                <FileText className="h-4 w-4" />
                <span className="font-semibold tabular-nums text-foreground">{m.docCount}</span>
                {m.docCount === 1 ? "document" : "documents"}
              </span>
              <span className="flex items-center gap-1.5" data-testid={`text-matter-convs-${m.id}`}>
                <MessageCircle className="h-4 w-4" />
                <span className="font-semibold tabular-nums text-foreground">{m.conversationCount ?? 0}</span>
                {(m.conversationCount ?? 0) === 1 ? "conversation" : "conversations"}
              </span>
            </div>
          ) : (
            <span className="text-sm text-muted-foreground">Research folder</span>
          )}
          <div className="relative z-10 ml-auto flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
              onClick={onDelete}
              aria-label={`Delete ${m.name}`}
              data-testid={`button-delete-matter-${m.id}`}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
            <Button asChild variant="outline" size="sm" className="h-8">
              <Link href={`/matters/${m.id}`} data-testid={`button-open-matter-${m.id}`}>
                Open
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function HowItWorks() {
  const steps = [
    {
      icon: Globe,
      title: "Save what you're reading",
      body: "Paste a link to a web page or YouTube video. We keep the text, so it's there even if the page changes.",
    },
    {
      icon: Search,
      title: "Research on the web",
      body: "Look up a person, organization or company, or ask a question, and the findings are saved as a document.",
    },
    {
      icon: MessageCircle,
      title: "Ask across all of it",
      body: "Answers draw on this project's documents first, with Congress.gov bill details when you name a bill.",
    },
  ];
  return (
    <aside className="rounded-xl border bg-card p-5 shadow-sm" aria-labelledby="how-projects-work">
      <h2 id="how-projects-work" className="text-[17px] font-bold tracking-tight text-foreground">
        How a project works
      </h2>
      <ol className="mt-4 space-y-4">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#14253D] text-sm font-bold text-white dark:bg-[#078ACB]">
              {i + 1}
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <s.icon className="h-3.5 w-3.5 text-[#078ACB]" />
                {s.title}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </aside>
  );
}

function ProjectGridSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading projects">
      <Skeleton className="h-9 w-full rounded-md" />
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,22rem),1fr))]">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <Skeleton className="h-10 w-10 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
            <Skeleton className="mt-4 h-3 w-full" />
            <Skeleton className="mt-2 h-3 w-2/3" />
            <div className="mt-6 flex justify-between border-t pt-3">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-8 w-20" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
