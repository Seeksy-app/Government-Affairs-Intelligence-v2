import { Icon3D, type Icon3DName } from "@/components/icon-3d";
import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  Target, Users, FileText, Network,
  Search, ChevronRight, GripVertical, Plus, Trash2, X,
  User, UserPlus, Building2, Star, ArrowRight, Brain, Briefcase,
  Mail, Phone, ExternalLink, Shield, AlertCircle, Calendar,
  Sparkles, MapPin, Loader2, Landmark, MoreHorizontal,
} from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { getAvatarUrl } from "@/lib/avatar-utils";
import type { StrategyBoard, StrategyCard, LegistormStaffer } from "@shared/schema";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { EmptyState as EmptyState3D } from "@/components/empty-state";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

const STRATEGY_3D: Partial<Record<string, Icon3DName>> = {
  kanban: "pipeline",
  pathfinder: "path",
  "bill-influence": "influence",
  access: "access",
  "power-grid": "grid",
};

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <Icon className="h-5 w-5 text-muted-foreground" />
      </div>
      <p className="mt-4 text-sm font-semibold">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

type ActiveView = "access" | "kanban" | "bill-influence" | "pathfinder" | "power-grid";

const INFLUENCE_TIERS: Record<string, { score: number; label: string; color: string; pillClass: string }> = {
  "Chief of Staff": { score: 95, label: "Critical", color: "default", pillClass: "bg-[#14253D] text-white dark:bg-white/15" },
  "Legislative Director": { score: 90, label: "Critical", color: "default", pillClass: "bg-[#14253D] text-white dark:bg-white/15" },
  "Deputy Chief of Staff": { score: 88, label: "Very High", color: "default", pillClass: "bg-primary text-primary-foreground" },
  "Policy Director": { score: 85, label: "Very High", color: "default", pillClass: "bg-primary text-primary-foreground" },
  "Communications Director": { score: 80, label: "High", color: "secondary", pillClass: "bg-primary/10 text-primary" },
  "Senior Policy Advisor": { score: 78, label: "High", color: "secondary", pillClass: "bg-primary/10 text-primary" },
  "Senior Advisor": { score: 78, label: "High", color: "secondary", pillClass: "bg-primary/10 text-primary" },
  "Counsel": { score: 75, label: "High", color: "secondary", pillClass: "bg-primary/10 text-primary" },
  "General Counsel": { score: 75, label: "High", color: "secondary", pillClass: "bg-primary/10 text-primary" },
  "Press Secretary": { score: 72, label: "High", color: "secondary", pillClass: "bg-primary/10 text-primary" },
  "Scheduler": { score: 70, label: "Moderate", color: "outline", pillClass: "bg-muted text-foreground/80" },
  "Legislative Assistant": { score: 65, label: "Moderate", color: "outline", pillClass: "bg-muted text-foreground/80" },
  "Legislative Aide": { score: 60, label: "Moderate", color: "outline", pillClass: "bg-muted text-foreground/80" },
  "Legislative Correspondent": { score: 55, label: "Moderate", color: "outline", pillClass: "bg-muted text-foreground/80" },
  "Staff Assistant": { score: 40, label: "Entry", color: "outline", pillClass: "bg-muted text-muted-foreground" },
  "Intern": { score: 20, label: "Entry", color: "outline", pillClass: "bg-muted text-muted-foreground" },
};

function getInfluenceScore(title: string): { score: number; label: string; color: string; pillClass: string } {
  const normalizedTitle = title?.toLowerCase() || "";
  for (const [key, value] of Object.entries(INFLUENCE_TIERS)) {
    if (normalizedTitle.includes(key.toLowerCase())) return value;
  }
  if (normalizedTitle.includes("director")) return { score: 80, label: "High", color: "secondary", pillClass: "bg-primary/10 text-primary" };
  if (normalizedTitle.includes("senior")) return { score: 75, label: "High", color: "secondary", pillClass: "bg-primary/10 text-primary" };
  if (normalizedTitle.includes("advisor") || normalizedTitle.includes("adviser")) return { score: 70, label: "Moderate", color: "outline", pillClass: "bg-muted text-foreground/80" };
  if (normalizedTitle.includes("manager")) return { score: 65, label: "Moderate", color: "outline", pillClass: "bg-muted text-foreground/80" };
  if (normalizedTitle.includes("assistant")) return { score: 45, label: "Entry", color: "outline", pillClass: "bg-muted text-muted-foreground" };
  return { score: 50, label: "Moderate", color: "outline", pillClass: "bg-muted text-foreground/80" };
}

function renderMarkdown(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-10 text-center shadow-sm" role="alert">
      <p className="text-base font-semibold text-foreground">We couldn't load {what}</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">This is usually a brief hiccup on our side. Try again in a moment.</p>
      <Button variant="outline" className="mt-4" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

const BAND_FILTER =
  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium text-white/75 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 aria-pressed:bg-white aria-pressed:text-[#14253D] aria-pressed:shadow-sm";

// Named saves for Strategy Board tools. Saves the view's *parameters* (not a
// snapshot) — loading one re-runs against live data.
function SavedViewsBar({
  view,
  currentName,
  currentParams,
  onLoad,
}: {
  view: string;
  currentName: string;
  currentParams: Record<string, unknown> | null;
  onLoad: (params: any) => void;
}) {
  const { toast } = useToast();

  const { data: savedViews } = useQuery<Array<{ id: string; name: string; params: any }>>({
    queryKey: ["/api/strategy/saved-views", view],
    queryFn: async () => {
      const res = await fetch(`/api/strategy/saved-views?view=${encodeURIComponent(view)}`, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    staleTime: 10000,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/strategy/saved-views", {
        view,
        name: currentName,
        params: currentParams,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategy/saved-views", view] });
      toast({ title: `Saved "${currentName}"` });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to save", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => apiRequest("DELETE", `/api/strategy/saved-views/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategy/saved-views", view] });
    },
  });

  const alreadySaved = savedViews?.some((v) => v.name === currentName) ?? false;
  const hasContent = (savedViews?.length ?? 0) > 0 || currentParams !== null;
  if (!hasContent) return null;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs font-medium text-muted-foreground">Saved:</span>
      {savedViews?.map((v) => (
        <Badge
          key={v.id}
          variant="outline"
          className="cursor-pointer hover-elevate gap-1.5 py-1 pl-2.5 pr-1.5"
          onClick={() => onLoad(v.params)}
          data-testid={`saved-view-${v.id}`}
        >
          {v.name}
          <button
            type="button"
            className="opacity-50 hover:opacity-100"
            onClick={(e) => {
              e.stopPropagation();
              deleteMutation.mutate(v.id);
            }}
            aria-label={`Delete saved view ${v.name}`}
            data-testid={`delete-saved-view-${v.id}`}
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </Badge>
      ))}
      {(savedViews?.length ?? 0) === 0 && (
        <span className="text-xs text-muted-foreground">none yet</span>
      )}
      {currentParams !== null && !alreadySaved && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7"
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          data-testid="button-save-view"
        >
          <Star className="h-3.5 w-3.5 mr-1" /> Save current
        </Button>
      )}
    </div>
  );
}

function AccessMappingBoard() {
  const [targetQuery, setTargetQuery] = useState("");
  const [selectedMember, setSelectedMember] = useState<string | null>(null);
  const [selectedMemberName, setSelectedMemberName] = useState("");
  const { toast } = useToast();

  const { data: memberResultsRaw, isLoading: searchingMembers } = useQuery<any[]>({
    queryKey: ["/api/congress/members", targetQuery],
    queryFn: async () => {
      if (!targetQuery || targetQuery.length < 2) return [];
      const res = await fetch(`/api/congress/members?search=${encodeURIComponent(targetQuery)}`, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: targetQuery.length >= 2,
    staleTime: 30000,
  });

  const memberResults = useMemo(() => {
    if (!memberResultsRaw || memberResultsRaw.length === 0) return memberResultsRaw;
    const q = targetQuery.toLowerCase().trim();
    const qWords = q.split(/\s+/);
    return [...memberResultsRaw].sort((a, b) => {
      const aName = (a.name || "").toLowerCase();
      const bName = (b.name || "").toLowerCase();
      const aFirst = (a.firstName || "").toLowerCase();
      const aLast = (a.lastName || "").toLowerCase();
      const bFirst = (b.firstName || "").toLowerCase();
      const bLast = (b.lastName || "").toLowerCase();

      const scoreMatch = (name: string, first: string, last: string) => {
        if (name === q) return 100;
        if (qWords.length >= 2 && qWords.every(w => name.includes(w))) return 90;
        if (qWords.length >= 2 && qWords.some(w => last === w) && qWords.some(w => first.startsWith(w))) return 85;
        if (last === qWords[qWords.length - 1]) return 70;
        if (name.startsWith(q)) return 60;
        return 0;
      };

      return scoreMatch(bName, bFirst, bLast) - scoreMatch(aName, aFirst, aLast);
    });
  }, [memberResultsRaw, targetQuery]);

  const { data: staffersForMember, isLoading: loadingStaffers } = useQuery<{
    staffers: LegistormStaffer[];
    total: number;
  }>({
    queryKey: ["/api/strategy/access-map", selectedMember],
    queryFn: async () => {
      const res = await fetch(`/api/strategy/access-map?memberName=${encodeURIComponent(selectedMemberName)}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch staffers");
      return res.json();
    },
    enabled: !!selectedMember,
    staleTime: 30000,
  });

  const { data: aiStrategy, isLoading: loadingAI, refetch: fetchAIStrategy } = useQuery<{ strategy: string }>({
    queryKey: ["/api/strategy/ai-access", selectedMember],
    queryFn: async () => {
      const res = await fetch(`/api/strategy/ai-access?memberName=${encodeURIComponent(selectedMemberName)}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to get SI strategy");
      return res.json();
    },
    enabled: false,
  });

  const rankedStaffers = useMemo(() => {
    if (!staffersForMember?.staffers) return [];
    return [...staffersForMember.staffers].sort((a, b) => {
      const scoreA = getInfluenceScore(a.currentTitle || "");
      const scoreB = getInfluenceScore(b.currentTitle || "");
      return scoreB.score - scoreA.score;
    });
  }, [staffersForMember]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold" data-testid="text-access-mapping-title">Access Mapping</h2>
        <p className="text-sm text-muted-foreground">Select a Member of Congress to see their staff ranked by influence and accessibility</p>
      </div>

      <SavedViewsBar
        view="access"
        currentName={selectedMemberName}
        currentParams={selectedMember ? { memberId: selectedMember, memberName: selectedMemberName } : null}
        onLoad={(p) => {
          setSelectedMember(p.memberId);
          setSelectedMemberName(p.memberName);
          setTargetQuery(p.memberName);
        }}
      />

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search for a Senator or Representative..."
                value={targetQuery}
                onChange={(e) => { setTargetQuery(e.target.value); setSelectedMember(null); }}
                className="pl-9"
                data-testid="input-member-search"
              />
            </div>
            {searchingMembers && <Skeleton className="h-10 w-full" />}
            {memberResults && memberResults.length > 0 && !selectedMember && (
              <div className="border rounded-md max-h-96 overflow-auto">
                {memberResults.map((m: any) => (
                  <button
                    key={m.bioguideId || m.name}
                    className="w-full text-left px-4 py-3 hover:bg-muted/50 flex items-center gap-3 border-b last:border-b-0 transition-colors"
                    onClick={() => {
                      setSelectedMember(m.bioguideId || m.name);
                      setSelectedMemberName(m.name || m.directoryName || "");
                      setTargetQuery(m.name || m.directoryName || "");
                    }}
                    data-testid={`button-select-member-${m.bioguideId}`}
                  >
                    <Avatar className="h-10 w-10 shrink-0">
                      <AvatarImage src={getAvatarUrl(m.name, m.imageUrl)} alt={m.name} />
                      <AvatarFallback className="text-xs bg-primary/10 text-primary">
                        {(m.firstName?.[0] || "") + (m.lastName?.[0] || "")}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm">{m.name || m.directoryName}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.partyName} - {m.state} {m.district ? `District ${m.district}` : ""} ({m.terms?.[0]?.chamber || "Congress"})
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {selectedMember && (
        <>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="text-lg font-semibold">{selectedMemberName}</h3>
              <p className="text-sm text-muted-foreground">
                {rankedStaffers.length} staffers found - ranked by influence level
              </p>
            </div>
            <Button
              onClick={() => fetchAIStrategy()}
              disabled={loadingAI}
              data-testid="button-ai-strategy"
            >
              {loadingAI ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Target className="h-4 w-4 mr-2" />}
              Draft Access Strategy
            </Button>
          </div>

          {aiStrategy?.strategy && (
            <Card>
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-base font-semibold">
                  Recommended Access Strategy
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 pt-0">
                <div className="text-sm whitespace-pre-wrap" data-testid="text-ai-strategy">{renderMarkdown(aiStrategy.strategy)}</div>
              </CardContent>
            </Card>
          )}

          {loadingStaffers ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[...Array(4)].map((_, i) => (
                <Card key={i}><CardContent className="p-4"><Skeleton className="h-24 w-full" /></CardContent></Card>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rankedStaffers.map((staffer, idx) => {
                const influence = getInfluenceScore(staffer.currentTitle || "");
                return (
                  <Card key={staffer.id} data-testid={`card-staffer-${staffer.legistormId}`}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-sm shrink-0">
                            {idx + 1}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-sm truncate">{staffer.fullName}</p>
                            <p className="text-xs text-muted-foreground truncate">{staffer.currentTitle}</p>
                          </div>
                        </div>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span className={`text-xs font-medium px-2.5 py-0.5 rounded-full ${influence.pillClass}`}>
                                {influence.label}
                              </span>
                              <span className="text-xs text-muted-foreground">{influence.score}/100</span>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent side="left">
                            <p className="font-medium">{influence.label} Influence ({influence.score}/100)</p>
                            <p className="text-xs text-muted-foreground">Based on title: {staffer.currentTitle}</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2 items-center">
                        {staffer.email && (
                          <a href={`mailto:${staffer.email}`} className="text-xs text-muted-foreground flex min-w-0 max-w-full items-center gap-1 hover:text-primary">
                            <Mail className="h-3 w-3 shrink-0" /> <span className="truncate">{staffer.email}</span>
                          </a>
                        )}
                        {staffer.phone && (
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Phone className="h-3 w-3" /> {staffer.phone}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {staffer.chamber && <Badge variant="outline" className="text-xs">{staffer.chamber}</Badge>}
                        {staffer.state && <Badge variant="outline" className="text-xs">{staffer.state}</Badge>}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
              {rankedStaffers.length === 0 && (
                <Card className="col-span-full">
                  <EmptyState
                    icon={Users}
                    title="No staffers found"
                    description="No staffers found for this member in the LegiStorm directory"
                  />
                </Card>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const KANBAN_STAGES = ["Identify", "Research", "Outreach", "In Progress", "Connected"];
const OUTREACH_STAGES = ["Outreach", "In Progress"];
const SELECTED_BOARD_KEY = "strategy-selected-board";

// Shared by the page header (counts) and the pipeline, so both read one cache.
async function fetchBoards(): Promise<StrategyBoard[]> {
  const res = await fetch("/api/strategy/boards", { credentials: "include" });
  if (!res.ok) throw new Error(`${res.status}: Failed to fetch boards`);
  return res.json();
}
async function fetchCards(boardId: string): Promise<StrategyCard[]> {
  const res = await fetch(`/api/strategy/boards/${boardId}/cards`, { credentials: "include" });
  if (!res.ok) throw new Error(`${res.status}: Failed to fetch cards`);
  return res.json();
}
function useBoards() {
  return useQuery<StrategyBoard[]>({ queryKey: ["/api/strategy/boards"], queryFn: fetchBoards, staleTime: 10000 });
}
function useBoardCards(boardId: string | null) {
  return useQuery<StrategyCard[]>({
    queryKey: ["/api/strategy/boards", boardId, "cards"],
    queryFn: () => fetchCards(boardId!),
    enabled: !!boardId,
    staleTime: 5000,
  });
}

function PipelineSkeleton() {
  return (
    <div className="grid grid-flow-col auto-cols-[minmax(15rem,1fr)] gap-3 overflow-x-auto pb-4" aria-busy="true" aria-label="Loading pipeline">
      {KANBAN_STAGES.map((stage) => (
        <div key={stage} className={`rounded-xl border border-t-4 ${STAGE_STYLES[stage]?.accent} bg-muted/30 p-3`}>
          <Skeleton className="mb-3 h-4 w-24" />
          <div className="space-y-2">
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}
// Stage identity follows the brand guide's accent-top card pattern: neutral
// surfaces, a single colored signal per column, progression cool → warm →
// resolved instead of a pastel rainbow.
const STAGE_STYLES: Record<string, { accent: string; dot: string; badge: string }> = {
  "Identify":    { accent: "border-t-[#9FB0C4]", dot: "bg-[#9FB0C4]", badge: "bg-[#9FB0C4]/20 text-[#5A6B80] dark:text-[#9FB0C4]" },
  "Research":    { accent: "border-t-[#078ACB]", dot: "bg-[#078ACB]", badge: "bg-[#078ACB]/15 text-[#078ACB]" },
  "Outreach":    { accent: "border-t-[#D97706]", dot: "bg-[#D97706]", badge: "bg-[#D97706]/15 text-[#B45309] dark:text-[#F59E0B]" },
  "In Progress": { accent: "border-t-[#14253D] dark:border-t-[#5A7Ba6]", dot: "bg-[#14253D] dark:bg-[#5A7BA6]", badge: "bg-[#14253D]/10 text-[#14253D] dark:bg-white/10 dark:text-[#C9D2DE]" },
  "Connected":   { accent: "border-t-[#059669]", dot: "bg-[#059669]", badge: "bg-[#059669]/15 text-[#047857] dark:text-[#34D399]" },
};

// Guided steps for a strategy — statuses computed from actual board state so
// anyone opening the strategy knows what to do next.
function StepStrip({
  boardId,
  hasGoal,
  cardCount,
  outreachStarted,
  suggesting,
  onSuggest,
  onMapPath,
}: {
  boardId: string;
  hasGoal: boolean;
  cardCount: number;
  outreachStarted: boolean;
  suggesting: boolean;
  onSuggest: () => void;
  onMapPath: () => void;
}) {
  const pathMapped = typeof window !== "undefined" && localStorage.getItem(`strategy-pathmapped-${boardId}`) === "1";
  const hasTargets = cardCount > 0;

  const steps: Array<{ label: string; done: boolean; action?: { label: string; onClick: () => void; busy?: boolean } }> = [
    { label: "Define the goal", done: hasGoal },
    {
      label: "Add targets",
      done: hasTargets,
      action: !hasTargets ? { label: "Suggest", onClick: onSuggest, busy: suggesting } : undefined,
    },
    {
      label: "Map your path",
      done: pathMapped,
      action: { label: "Open Path Finder", onClick: onMapPath },
    },
    { label: "Run outreach", done: outreachStarted },
  ];
  const nextIdx = steps.findIndex((s) => !s.done);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2" data-testid="strategy-step-strip">
      {steps.map((s, i) => {
        const isNext = i === nextIdx;
        const accent = s.done ? "border-t-[#059669]" : isNext ? "border-t-[#078ACB]" : "border-t-border";
        return (
          <div key={s.label} className={`border border-t-[3px] ${accent} bg-muted/30 rounded-b-md px-3 py-2`}>
            <p className={`text-[11px] font-semibold ${s.done ? "text-[#059669]" : isNext ? "text-[#078ACB]" : "text-muted-foreground"}`}>
              {s.done ? "✓ " : ""}Step {i + 1}{isNext && !s.done ? " · next" : ""}
            </p>
            <div className="flex items-center justify-between gap-2 mt-0.5">
              <p className={`text-sm font-medium ${s.done || isNext ? "" : "text-muted-foreground"}`}>{s.label}</p>
              {s.action && (isNext || !s.done) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs text-[#078ACB]"
                  onClick={s.action.onClick}
                  disabled={s.action.busy}
                  data-testid={`step-action-${i + 1}`}
                >
                  {s.action.busy ? "…" : s.action.label}
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StrategyKanbanBoard({
  onMapPath,
  selectedBoardId,
  setSelectedBoardId,
}: {
  onMapPath: (target: string) => void;
  selectedBoardId: string | null;
  setSelectedBoardId: (id: string | null) => void;
}) {
  const { toast } = useToast();
  const [showNewBoard, setShowNewBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");
  const [newBoardDesc, setNewBoardDesc] = useState("");
  const [newBoardKeywords, setNewBoardKeywords] = useState("");
  const [addCardStage, setAddCardStage] = useState<string | null>(null);
  const [addCardSearch, setAddCardSearch] = useState("");
  const [dragCard, setDragCard] = useState<string | null>(null);
  const [addingKeyword, setAddingKeyword] = useState(false);
  const [newKeyword, setNewKeyword] = useState("");

  const { data: boards, error: boardsError, refetch: refetchBoards } = useBoards();
  const { data: cards, error: cardsError, refetch: refetchCards } = useBoardCards(selectedBoardId);

  const { data: searchResults } = useQuery<{ staffers: LegistormStaffer[] }>({
    queryKey: ["/api/legistorm/staffers", addCardSearch],
    queryFn: async () => {
      const res = await fetch(`/api/legistorm/staffers?q=${encodeURIComponent(addCardSearch)}&limit=10`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to search");
      return res.json();
    },
    enabled: addCardSearch.length >= 2,
    staleTime: 30000,
  });

  const createBoardMutation = useMutation({
    mutationFn: async () => {
      const desc = newBoardKeywords
        ? `${newBoardDesc}\n\nKeywords: ${newBoardKeywords}`.trim()
        : newBoardDesc;
      return apiRequest("POST", "/api/strategy/boards", { name: newBoardName, description: desc });
    },
    onSuccess: async (res) => {
      const board = await res.json();
      queryClient.invalidateQueries({ queryKey: ["/api/strategy/boards"] });
      setSelectedBoardId(board.id);
      setShowNewBoard(false);
      setNewBoardName("");
      setNewBoardDesc("");
      setNewBoardKeywords("");
      toast({ title: "Board created" });
    },
  });

  const addCardMutation = useMutation({
    mutationFn: async (data: { entityType: string; entityId: string; entityName: string; entityMeta: any; stage: string }) => {
      return apiRequest("POST", `/api/strategy/boards/${selectedBoardId}/cards`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategy/boards", selectedBoardId, "cards"] });
      setAddCardStage(null);
      setAddCardSearch("");
    },
  });

  const moveCardMutation = useMutation({
    mutationFn: async ({ cardId, stage }: { cardId: string; stage: string }) => {
      return apiRequest("PATCH", `/api/strategy/cards/${cardId}`, { stage });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategy/boards", selectedBoardId, "cards"] });
    },
    onError: (error: Error) => {
      toast({ title: "Couldn't move that target", description: error.message, variant: "destructive" });
    },
  });

  const deleteCardMutation = useMutation({
    mutationFn: async (cardId: string) => {
      return apiRequest("DELETE", `/api/strategy/cards/${cardId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategy/boards", selectedBoardId, "cards"] });
    },
    onError: (error: Error) => {
      toast({ title: "Couldn't remove that target", description: error.message, variant: "destructive" });
    },
  });

  const deleteBoardMutation = useMutation({
    mutationFn: async (boardId: string) => {
      return apiRequest("DELETE", `/api/strategy/boards/${boardId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategy/boards"] });
      setSelectedBoardId(null);
    },
  });

  // Auto-select: keep the remembered board if it still exists, otherwise the
  // most recent one. Never leave the user staring at "No board selected".
  useEffect(() => {
    if (!boards || boards.length === 0) return;
    const exists = selectedBoardId && boards.some((b) => b.id === selectedBoardId);
    if (!exists) setSelectedBoardId(boards[0].id);
  }, [boards, selectedBoardId]);

  const selectedBoard = boards?.find(b => b.id === selectedBoardId);
  const boardKeywords = selectedBoard?.description?.includes("Keywords:")
    ? selectedBoard.description.split("Keywords:")[1].split(",").map(k => k.trim()).filter(Boolean)
    : [];

  // Keywords are stored inside board.description ("…\n\nKeywords: a, b").
  // Rewrite that suffix; the base description is preserved.
  const updateKeywordsMutation = useMutation({
    mutationFn: async (keywords: string[]) => {
      const base = (selectedBoard?.description ?? "").split("Keywords:")[0].trim();
      const description = keywords.length > 0
        ? `${base}${base ? "\n\n" : ""}Keywords: ${keywords.join(", ")}`
        : base;
      const res = await apiRequest("PATCH", `/api/strategy/boards/${selectedBoardId}`, { description });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategy/boards"] });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to update keywords", description: error.message, variant: "destructive" });
    },
  });

  const addKeyword = () => {
    const kw = newKeyword.trim();
    if (!kw) return;
    if (boardKeywords.some((k) => k.toLowerCase() === kw.toLowerCase())) {
      toast({ title: "Already a keyword", description: `"${kw}" is on this board.` });
      return;
    }
    updateKeywordsMutation.mutate([...boardKeywords, kw]);
    setNewKeyword("");
    setAddingKeyword(false);
  };

  const addToContactsMutation = useMutation({
    mutationFn: async (card: StrategyCard) => {
      const meta = (card.entityMeta ?? {}) as Record<string, any>;
      const nameParts = card.entityName.trim().split(/\s+/);
      const res = await apiRequest("POST", "/api/contacts", {
        firstName: nameParts[0] || card.entityName,
        lastName: nameParts.slice(1).join(" ") || "(unknown)",
        title: meta.title || "",
        organization: meta.office || "",
        email: meta.email || "",
        party: meta.party || "",
        chamber: meta.chamber || "",
        notes: `Added from Strategy Pipeline${selectedBoard ? ` — board: ${selectedBoard.name}` : ""}`,
      });
      return res.json();
    },
    onSuccess: (_data, card) => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      toast({ title: `${card.entityName} added to Contacts` });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to add contact", description: error.message, variant: "destructive" });
    },
  });

  const suggestMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/strategy/boards/${selectedBoardId}/suggest-cards`);
      return res.json();
    },
    onSuccess: (data: { created: unknown[]; message?: string }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategy/boards", selectedBoardId, "cards"] });
      toast({
        title: data.created.length > 0 ? `Added ${data.created.length} suggested staffers to Identify` : "No new suggestions",
        description: data.message ?? (data.created.length > 0 ? "Ranked by fit against this board's keywords." : undefined),
      });
    },
    onError: (error: Error) => {
      toast({ title: "SI suggest failed", description: error.message, variant: "destructive" });
    },
  });

  return (
    <div className="space-y-4">
      <SectionHeader
        className="mb-0"
        title={<span data-testid="text-kanban-title">{selectedBoard?.name ?? "Strategy pipeline"}</span>}
        count={selectedBoard && cards ? cards.length : null}
        description={
          selectedBoard
            ? (selectedBoard.description ?? "").split("Keywords:")[0].trim() ||
              "Move each target from Identify to Connected as your outreach progresses."
            : "Organize staffers and contacts into engagement stages."
        }
        actions={
        <div className="flex flex-wrap items-center gap-2">
          {boards && boards.length > 0 && (
          <Select value={selectedBoardId || ""} onValueChange={setSelectedBoardId}>
            <SelectTrigger className="w-full sm:w-[200px]" data-testid="select-board">
              <SelectValue placeholder="Select a board" />
            </SelectTrigger>
            <SelectContent>
              {boards?.map((b) => (
                <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          )}
          {selectedBoard && (
            <Button
              variant="outline"
              onClick={() => suggestMutation.mutate()}
              disabled={suggestMutation.isPending || boardKeywords.length === 0}
              title={boardKeywords.length === 0 ? "Add keywords to this board to enable suggestions" : undefined}
              data-testid="button-ai-suggest"
            >
              {suggestMutation.isPending ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Finding…</>
              ) : (
                <><UserPlus className="h-4 w-4 mr-2" /> Suggest Targets</>
              )}
            </Button>
          )}
          <Button onClick={() => setShowNewBoard(true)} data-testid="button-new-board">
            <Plus className="h-4 w-4 mr-2" /> New board
          </Button>
        </div>
        }
      />

      <Dialog open={showNewBoard} onOpenChange={setShowNewBoard}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Strategy Board</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Board Name</label>
              <Input
                placeholder="e.g., Senate Outreach Q1, Veteran Affairs Strategy"
                value={newBoardName}
                onChange={(e) => setNewBoardName(e.target.value)}
                data-testid="input-board-name"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Description</label>
              <Textarea
                placeholder="What is this board for? (optional)"
                value={newBoardDesc}
                onChange={(e) => setNewBoardDesc(e.target.value)}
                data-testid="input-board-desc"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Keywords</label>
              <Input
                placeholder="e.g., veterans, defense, healthcare, infrastructure"
                value={newBoardKeywords}
                onChange={(e) => setNewBoardKeywords(e.target.value)}
                data-testid="input-board-keywords"
              />
              <p className="text-xs text-muted-foreground mt-1">Comma-separated keywords to help find related bills and staffers</p>
            </div>
            <Button onClick={() => createBoardMutation.mutate()} disabled={!newBoardName || createBoardMutation.isPending} data-testid="button-create-board">
              Create Board
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {boardsError && !boards ? (
        <LoadError what="your strategies" onRetry={() => refetchBoards()} />
      ) : !boards ? (
        <PipelineSkeleton />
      ) : boards.length === 0 ? (
        <EmptyState3D
          icon="pipeline"
          title="Start your first strategy"
          description="A strategy is one goal (a bill, a rule, a member) and the staffers you need to reach for it. Add keywords and we'll suggest targets from the staff directory."
          action={
            <Button onClick={() => setShowNewBoard(true)} data-testid="button-create-first-board">
              <Plus className="h-4 w-4 mr-2" /> Create a strategy
            </Button>
          }
        />
      ) : null}

      {selectedBoard && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-medium text-muted-foreground">Keywords:</span>
          {boardKeywords.map((keyword) => (
            <Badge key={keyword} variant="secondary" className="text-xs gap-1 pr-1">
              {keyword}
              <button
                type="button"
                className="opacity-50 hover:opacity-100"
                onClick={() => updateKeywordsMutation.mutate(boardKeywords.filter((k) => k !== keyword))}
                disabled={updateKeywordsMutation.isPending}
                aria-label={`Remove keyword ${keyword}`}
                data-testid={`remove-keyword-${keyword}`}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
          {addingKeyword ? (
            <Input
              autoFocus
              className="h-6 w-40 text-xs"
              placeholder="new keyword…"
              value={newKeyword}
              onChange={(e) => setNewKeyword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); addKeyword(); }
                if (e.key === "Escape") { setAddingKeyword(false); setNewKeyword(""); }
              }}
              onBlur={() => { if (newKeyword.trim()) addKeyword(); else setAddingKeyword(false); }}
              data-testid="input-new-keyword"
            />
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs text-muted-foreground"
              onClick={() => setAddingKeyword(true)}
              data-testid="button-add-keyword"
            >
              <Plus className="h-3 w-3 mr-0.5" /> Add
            </Button>
          )}
        </div>
      )}

      {selectedBoard && (
        <StepStrip
          boardId={selectedBoard.id}
          hasGoal={boardKeywords.length > 0}
          cardCount={(cards || []).length}
          outreachStarted={(cards || []).some((c) => ["Outreach", "In Progress", "Connected"].includes(c.stage))}
          suggesting={suggestMutation.isPending}
          onSuggest={() => suggestMutation.mutate()}
          onMapPath={() => {
            localStorage.setItem(`strategy-pathmapped-${selectedBoard.id}`, "1");
            onMapPath(selectedBoard.targetName || boardKeywords[0] || selectedBoard.name);
          }}
        />
      )}

      {selectedBoard && cardsError && !cards && (
        <LoadError what="this strategy's targets" onRetry={() => refetchCards()} />
      )}
      {selectedBoard && !cards && !cardsError && <PipelineSkeleton />}

      {selectedBoard && cards && (
        <div className="grid grid-flow-col auto-cols-[minmax(15rem,1fr)] gap-3 overflow-x-auto pb-4">
          {KANBAN_STAGES.map((stage) => {
            const stageCards = (cards || []).filter(c => c.stage === stage).sort((a, b) => (a.position || 0) - (b.position || 0));
            return (
              <div
                key={stage}
                className={`flex min-w-0 flex-col rounded-xl border border-t-4 ${STAGE_STYLES[stage]?.accent || "border-t-border"} bg-muted/40 p-3 transition-shadow`}
                onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("ring-2", "ring-primary"); }}
                onDragLeave={(e) => { e.currentTarget.classList.remove("ring-2", "ring-primary"); }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.remove("ring-2", "ring-primary");
                  if (dragCard) {
                    moveCardMutation.mutate({ cardId: dragCard, stage });
                    setDragCard(null);
                  }
                }}
                data-testid={`kanban-column-${stage.toLowerCase().replace(/\s+/g, "-")}`}
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${STAGE_STYLES[stage]?.dot || "bg-muted-foreground"}`} aria-hidden />
                    <h4 className="font-semibold text-sm tracking-tight">{stage}</h4>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${STAGE_STYLES[stage]?.badge || "bg-muted"}`}>
                    {stageCards.length}
                  </span>
                </div>

                <div className="min-h-[100px] flex-1 space-y-2">
                  {stageCards.length === 0 && (
                    <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-foreground/15 px-3 text-center text-xs text-muted-foreground">
                      Drag a target here, or use a card's ⋯ menu
                    </div>
                  )}
                  {stageCards.map((card) => {
                    const meta = (card.entityMeta || {}) as Record<string, any>;
                    return (
                      <div
                        key={card.id}
                        draggable
                        onDragStart={() => setDragCard(card.id)}
                        onDragEnd={() => setDragCard(null)}
                        className={`group cursor-grab rounded-lg border bg-card p-3 shadow-sm transition hover:border-primary/40 hover:shadow-md active:cursor-grabbing ${dragCard === card.id ? "opacity-50" : ""}`}
                        data-testid={`card-kanban-${card.id}`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">{card.entityName}</p>
                            {meta.title && <p className="mt-0.5 line-clamp-2 text-xs text-foreground/75">{meta.title}</p>}
                          </div>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="-mr-1.5 -mt-1 h-7 w-7 shrink-0 text-muted-foreground"
                                aria-label={`Actions for ${card.entityName}`}
                                data-testid={`button-card-menu-${card.id}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                              <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground">Move to</DropdownMenuLabel>
                              {KANBAN_STAGES.filter((st) => st !== card.stage).map((st) => (
                                <DropdownMenuItem
                                  key={st}
                                  onClick={() => moveCardMutation.mutate({ cardId: card.id, stage: st })}
                                  data-testid={`menu-move-${card.id}-${st.toLowerCase().replace(/\s+/g, "-")}`}
                                >
                                  <span className={`mr-2 inline-block h-2 w-2 shrink-0 rounded-full ${STAGE_STYLES[st]?.dot}`} aria-hidden />
                                  {st}
                                </DropdownMenuItem>
                              ))}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => addToContactsMutation.mutate(card)}
                                disabled={addToContactsMutation.isPending}
                                data-testid={`button-add-contact-${card.id}`}
                              >
                                <UserPlus className="mr-2 h-4 w-4" />
                                Add to Contacts
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => deleteCardMutation.mutate(card.id)}
                                data-testid={`button-delete-card-${card.id}`}
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Remove from strategy
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                        {meta.office && (
                          <p className="mt-2 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                            <Landmark className="h-3 w-3 shrink-0" aria-hidden />
                            <span className="truncate">{meta.office}</span>
                          </p>
                        )}
                        {card.notes && (
                          <p className="mt-2 line-clamp-3 border-l-2 border-primary/30 pl-2 text-xs text-muted-foreground">{card.notes}</p>
                        )}
                        {(card.entityType !== "staffer" || card.priority === "high" || card.priority === "critical") && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {card.entityType !== "staffer" && (
                              <Badge variant="outline" className="text-xs capitalize">{card.entityType}</Badge>
                            )}
                            {card.priority === "high" && (
                              <Badge variant="outline" className="border-primary/20 bg-primary/5 text-xs text-primary">High priority</Badge>
                            )}
                            {card.priority === "critical" && <Badge className="bg-[#A53B39] text-xs text-white hover:bg-[#A53B39]">Critical</Badge>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <Dialog open={addCardStage === stage} onOpenChange={(open) => { if (!open) { setAddCardStage(null); setAddCardSearch(""); } }}>
                  <DialogTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full mt-2"
                      onClick={() => {
                        setAddCardStage(stage);
                        // Seed the search with the board's first keyword so
                        // relevant staffers appear before any typing.
                        if (boardKeywords[0]) setAddCardSearch(boardKeywords[0]);
                      }}
                      data-testid={`button-add-card-${stage.toLowerCase().replace(/\s+/g, "-")}`}
                    >
                      <Plus className="h-3 w-3 mr-1" /> Add
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Add to {stage}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                      <Input
                        placeholder="Search staffers..."
                        value={addCardSearch}
                        onChange={(e) => setAddCardSearch(e.target.value)}
                        data-testid="input-add-card-search"
                      />
                      {searchResults?.staffers?.map((s) => (
                        <button
                          key={s.id}
                          className="w-full text-left px-3 py-2 hover-elevate rounded-md border"
                          onClick={() => addCardMutation.mutate({
                            entityType: "staffer",
                            entityId: String(s.legistormId),
                            entityName: s.fullName || "",
                            entityMeta: { title: s.currentTitle, office: s.currentOffice, party: s.party, chamber: s.chamber, email: s.email },
                            stage,
                          })}
                          data-testid={`button-add-staffer-${s.legistormId}`}
                        >
                          <p className="text-sm font-medium">{s.fullName}</p>
                          <p className="text-xs text-muted-foreground">{s.currentTitle} - {s.currentOffice}</p>
                        </button>
                      ))}
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function BillInfluenceView() {
  const [billSearch, setBillSearch] = useState("");
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [selectedBillLabel, setSelectedBillLabel] = useState("");
  const { toast } = useToast();

  const { data: billResults, isLoading: searchingBills } = useQuery<any[]>({
    queryKey: ["/api/strategy/bill-search", billSearch],
    queryFn: async () => {
      if (!billSearch || billSearch.length < 2) return [];
      const res = await fetch(`/api/strategy/bill-search?q=${encodeURIComponent(billSearch)}`, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: billSearch.length >= 2,
    staleTime: 30000,
  });

  const { data: billInfluence, isLoading: loadingInfluence } = useQuery<{
    staffers: any[];
    aiStrategy: string;
  }>({
    queryKey: ["/api/strategy/bill-influence", selectedBillId],
    queryFn: async () => {
      const res = await fetch(`/api/strategy/bill-influence?billId=${encodeURIComponent(selectedBillId!)}&billLabel=${encodeURIComponent(selectedBillLabel)}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch influence data");
      return res.json();
    },
    enabled: !!selectedBillId,
    staleTime: 60000,
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold" data-testid="text-bill-influence-title">Bill Influence Map</h2>
        <p className="text-sm text-muted-foreground">See who worked on a bill and find the best paths to influence its outcome</p>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search bills by number or keyword (e.g., HR 1234, infrastructure)..."
              value={billSearch}
              onChange={(e) => { setBillSearch(e.target.value); setSelectedBillId(null); }}
              className="pl-9"
              data-testid="input-bill-search"
            />
          </div>
          {billResults && billResults.length > 0 && !selectedBillId && (
            <div className="border rounded-md mt-3 max-h-60 overflow-auto">
              {billResults.map((b: any, idx: number) => (
                <button
                  key={idx}
                  className="w-full text-left px-4 py-3 hover-elevate border-b last:border-b-0"
                  onClick={() => {
                    setSelectedBillId(b.billId || b.number);
                    setSelectedBillLabel(b.title || b.number);
                    setBillSearch(b.title || b.number);
                  }}
                  data-testid={`button-select-bill-${idx}`}
                >
                  <p className="text-sm font-medium">{b.type?.toUpperCase()}.{b.number} - {b.title}</p>
                  <p className="text-xs text-muted-foreground">Congress {b.congress}</p>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {selectedBillId && (
        <>
          {loadingInfluence ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[...Array(4)].map((_, i) => (<Card key={i}><CardContent className="p-4"><Skeleton className="h-24 w-full" /></CardContent></Card>))}
            </div>
          ) : (
            <>
              <h3 className="font-semibold text-lg">{selectedBillLabel}</h3>

              {billInfluence?.staffers && billInfluence.staffers.length > 0 ? (
                <div className="space-y-4">
                  <h4 className="font-medium text-sm text-muted-foreground">Connected Staffers ({billInfluence.staffers.length})</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {billInfluence.staffers.map((s: any, idx: number) => (
                      <Card key={idx} data-testid={`card-bill-staffer-${idx}`}>
                        <CardContent className="p-4">
                          <p className="font-medium text-sm">{s.stafferName}</p>
                          <p className="text-xs text-muted-foreground">{s.positionTitle}</p>
                          {s.role && <Badge variant="secondary" className="text-xs mt-1">{s.role}</Badge>}
                          {s.positionMemberName && (
                            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                              <User className="h-3 w-3" /> {s.positionMemberName}
                            </p>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              ) : (
                <Card>
                  <EmptyState
                    icon={FileText}
                    title="No staffer connections found for this bill yet"
                    description="Use Bill Mapping to connect staffers to bills"
                  />
                </Card>
              )}

              {billInfluence?.aiStrategy && (
                <Card>
                  <CardHeader className="p-5 pb-3">
                    <CardTitle className="text-base font-semibold">
                      Influence Strategy
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 pt-0">
                    <div className="text-sm whitespace-pre-wrap" data-testid="text-bill-ai-strategy">{renderMarkdown(billInfluence.aiStrategy)}</div>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function NetworkPathFinder({ prefill }: { prefill?: string | null }) {
  const [targetInput, setTargetInput] = useState("");
  const [pathResult, setPathResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  // Arriving from a strategy's "Map your path" step: run the search directly.
  useEffect(() => {
    if (prefill) {
      setTargetInput(prefill);
      findPath(prefill);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const findPath = async (targetOverride?: string) => {
    const target = (targetOverride ?? targetInput).trim();
    if (!target) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/strategy/find-path`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ target }),
      });
      if (!res.ok) throw new Error("Failed to find path");
      const data = await res.json();
      setPathResult(data);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold" data-testid="text-pathfinder-title">Network Path Finder</h2>
        <p className="text-sm text-muted-foreground">Find the shortest path to reach a target through your network of contacts and staffers</p>
      </div>

      <SavedViewsBar
        view="pathfinder"
        currentName={targetInput.trim()}
        currentParams={pathResult && targetInput.trim() ? { target: targetInput.trim() } : null}
        onLoad={(p) => {
          setTargetInput(p.target);
          findPath(p.target);
        }}
      />

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1 min-w-0">
              <Target className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Who do you need access to? (e.g., Senator Warren, Energy Committee Chair)"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                className="pl-9"
                onKeyDown={(e) => e.key === "Enter" && findPath()}
                data-testid="input-pathfinder-target"
              />
            </div>
            <Button onClick={() => findPath()} disabled={loading || !targetInput.trim()} data-testid="button-find-path">
              {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Search className="h-4 w-4 mr-2" />}
              Find Path
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-primary mb-3" />
            <p className="text-sm text-muted-foreground">Mapping connections to this office…</p>
          </CardContent>
        </Card>
      )}

      {pathResult && !loading && (
        <div className="space-y-4">
          {pathResult.aiRecommendation && (
            <Card className="border-primary/20 bg-primary/5">
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-base font-semibold">
                  Recommended Approach
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 pt-0">
                <div className="text-sm whitespace-pre-wrap" data-testid="text-path-ai-recommendation">
                  {pathResult.aiRecommendation.split("\n").map((line: string, lineIdx: number) => (
                    <span key={lineIdx}>
                      {renderMarkdown(line)}
                      {lineIdx < pathResult.aiRecommendation.split("\n").length - 1 && "\n"}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {pathResult.networkPaths && pathResult.networkPaths.length > 0 && (
            <Card className="border-[#078ACB]/40">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Network className="h-4 w-4 text-[#078ACB]" /> Warm Paths Through Your Network ({pathResult.networkPaths.length})
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  People your firm already knows, connected to this office by shared service history
                </p>
              </CardHeader>
              <CardContent className="space-y-2">
                {pathResult.networkPaths.map((p: any, idx: number) => (
                  <div key={idx} className="rounded-md border p-3" data-testid={`network-path-${idx}`}>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold">{p.contact.name}</span>
                      {p.contact.title && <span className="text-xs text-muted-foreground">({p.contact.title})</span>}
                      <ArrowRight className="h-3.5 w-3.5 text-[#078ACB] shrink-0" />
                      {p.kind === "insider" ? (
                        <span>currently <span className="font-semibold">inside the office</span> as {p.contactRoleThen || "staff"}</span>
                      ) : p.kind === "alumni" ? (
                        <span>
                          alum of <span className="font-semibold">{p.sharedOffice}</span>
                          {p.contactRoleThen && <> ({p.contactRoleThen})</>}
                        </span>
                      ) : (
                        <>
                          <span className="font-semibold">{p.targetStaffer?.fullName}</span>
                          {p.targetStaffer?.currentTitle && <span className="text-xs text-muted-foreground">({p.targetStaffer.currentTitle})</span>}
                        </>
                      )}
                    </div>
                    {p.kind === "co-tenure" && (
                      <p className="text-xs text-muted-foreground mt-1.5">
                        Served together at {p.sharedOffice} · {p.overlapStart} → {p.overlapEnd} ({p.overlapYears} yr{p.overlapYears === 1 ? "" : "s"} overlap)
                        {p.contactRoleThen && <> · your contact was {p.contactRoleThen}</>}
                      </p>
                    )}
                    {p.kind === "co-tenure" && p.targetStaffer?.email && (
                      <p className="text-xs mt-1">
                        <a href={`mailto:${p.targetStaffer.email}`} className="text-[#078ACB] font-medium hover:underline">
                          {p.targetStaffer.email}
                        </a>
                        <span className="text-muted-foreground"> — but ask {p.contact.name.split(" ")[0]} for the intro first</span>
                      </p>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {pathResult.scheduler && (
            <div className="rounded-md border bg-muted/40 px-4 py-3 text-sm flex flex-wrap items-center gap-2" data-testid="scheduler-strip">
              <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
              <span className="text-muted-foreground">Books the meeting:</span>
              <span className="font-semibold">{pathResult.scheduler.fullName}</span>
              {pathResult.scheduler.title && <span className="text-xs text-muted-foreground">({pathResult.scheduler.title})</span>}
              {pathResult.scheduler.email && (
                <a href={`mailto:${pathResult.scheduler.email}`} className="text-[#078ACB] font-medium hover:underline">
                  {pathResult.scheduler.email}
                </a>
              )}
            </div>
          )}

          {pathResult.directStaffers && pathResult.directStaffers.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Users className="h-4 w-4" /> Direct Access Points ({pathResult.directStaffers.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {pathResult.directStaffers.map((s: any, idx: number) => {
                    const influence = getInfluenceScore(s.currentTitle || "");
                    return (
                      <div key={idx} className="flex items-center gap-3 p-3 border rounded-md" data-testid={`path-staffer-${idx}`}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-xs shrink-0">
                              {influence.score}
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p className="font-medium">{influence.label} Influence ({influence.score}/100)</p>
                            <p className="text-xs text-muted-foreground">Based on title: {s.currentTitle}</p>
                          </TooltipContent>
                        </Tooltip>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{s.fullName}</p>
                          <p className="text-xs text-muted-foreground truncate">{s.currentTitle}</p>
                          {s.email && <p className="text-xs text-muted-foreground">{s.email}</p>}
                        </div>
                        <span className={`shrink-0 text-xs font-medium px-2.5 py-0.5 rounded-full ${influence.pillClass}`}>{influence.label}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {pathResult.committeeConnections && pathResult.committeeConnections.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Building2 className="h-4 w-4" /> Committee Connections
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {pathResult.committeeConnections.map((c: any, idx: number) => (
                    <div key={idx} className="flex items-center gap-2 p-2 border rounded-md" data-testid={`path-committee-${idx}`}>
                      <Badge variant="outline" className="text-xs">{c.committee}</Badge>
                      <span className="text-xs text-muted-foreground">{c.role}</span>
                      {c.stafferName && <span className="text-xs font-medium ml-auto">{c.stafferName}</span>}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {(!pathResult.directStaffers?.length && !pathResult.committeeConnections?.length && !pathResult.aiRecommendation) && (
            <Card>
              <EmptyState
                icon={Network}
                title="No direct paths found"
                description="Try a member's full name, their office, or a committee."
              />
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function PowerGridDashboard() {
  const [chamberFilter, setChamberFilter] = useState("all");
  const [partyFilter, setPartyFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const { data: gridData, isLoading } = useQuery<any[]>({
    queryKey: ["/api/strategy/power-grid", chamberFilter, partyFilter, stateFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (chamberFilter !== "all") params.set("chamber", chamberFilter);
      if (partyFilter !== "all") params.set("party", partyFilter);
      if (stateFilter) params.set("state", stateFilter);
      const res = await fetch(`/api/strategy/power-grid?${params.toString()}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch power grid");
      return res.json();
    },
    staleTime: 60000,
  });

  const filteredGrid = useMemo(() => {
    if (!gridData) return [];
    if (!searchQuery) return gridData;
    const q = searchQuery.toLowerCase();
    return gridData.filter((item: any) =>
      item.memberName?.toLowerCase().includes(q) ||
      item.state?.toLowerCase().includes(q)
    );
  }, [gridData, searchQuery]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold" data-testid="text-power-grid-title">Power Grid</h2>
        <p className="text-sm text-muted-foreground">Overview of Members of Congress with their key staff and influence indicators</p>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search members..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                data-testid="input-power-grid-search"
              />
            </div>
            <Select value={chamberFilter} onValueChange={setChamberFilter}>
              <SelectTrigger data-testid="select-power-grid-chamber">
                <SelectValue placeholder="Chamber" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Chambers</SelectItem>
                <SelectItem value="House">House</SelectItem>
                <SelectItem value="Senate">Senate</SelectItem>
              </SelectContent>
            </Select>
            <Select value={partyFilter} onValueChange={setPartyFilter}>
              <SelectTrigger data-testid="select-power-grid-party">
                <SelectValue placeholder="Party" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Parties</SelectItem>
                <SelectItem value="Republican">Republican</SelectItem>
                <SelectItem value="Democrat">Democrat</SelectItem>
                <SelectItem value="Independent">Independent</SelectItem>
              </SelectContent>
            </Select>
            <Input
              placeholder="State (e.g., CA, TX)"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value.toUpperCase())}
              maxLength={2}
              data-testid="input-power-grid-state"
            />
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (<Card key={i}><CardContent className="p-4"><Skeleton className="h-32 w-full" /></CardContent></Card>))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGrid.map((member: any, idx: number) => {
            const partyColor = member.party === "Republican" ? "text-red-700 dark:text-red-400" : member.party === "Democrat" ? "text-blue-700 dark:text-blue-400" : "text-muted-foreground";
            return (
              <Card key={idx} data-testid={`card-power-grid-${idx}`}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{member.memberName}</p>
                      <div className="flex flex-wrap items-center gap-1 mt-1">
                        <Badge variant="outline" className="text-xs">{member.chamber}</Badge>
                        <span className={`text-xs font-medium ${partyColor}`}>{member.party}</span>
                        <span className="text-xs text-muted-foreground">{member.state}</span>
                      </div>
                    </div>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="text-right shrink-0">
                          <p className="text-lg font-semibold tabular-nums text-foreground">{member.staffCount}</p>
                          <p className="text-xs text-muted-foreground">staff</p>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Total staffers tracked for {member.memberName}</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  {member.topStaffers && member.topStaffers.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">Key Staff:</p>
                      {member.topStaffers.slice(0, 3).map((s: any, sIdx: number) => {
                        const inf = getInfluenceScore(s.title || "");
                        return (
                          <div key={sIdx} className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-medium truncate">{s.name}</p>
                              <p className="text-xs text-muted-foreground truncate">{s.title}</p>
                            </div>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Badge variant={inf.color as any} className="text-xs shrink-0 cursor-help">{inf.score}</Badge>
                              </TooltipTrigger>
                              <TooltipContent side="left">
                                <p className="font-medium">{inf.label} Influence</p>
                                <p className="text-xs text-muted-foreground">{s.title} — Score: {inf.score}/100</p>
                              </TooltipContent>
                            </Tooltip>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
          {filteredGrid.length === 0 && (
            <Card className="col-span-full">
              <EmptyState
                icon={Search}
                title="No members found"
                description="No members found matching your filters"
              />
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

export default function StrategyBoardPage() {
  // Pipeline is home: the strategy is the primary object, the other tools
  // serve it. Reference tools are lookups, not steps in a sequence.
  const [activeView, setActiveView] = useState<ActiveView>("kanban");
  const [pathfinderPrefill, setPathfinderPrefill] = useState<string | null>(null);
  // Remember the selection across visits — boards persist server-side, but a
  // reset selection used to read as "my board got deleted".
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SELECTED_BOARD_KEY);
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (!selectedBoardId) return;
    try {
      localStorage.setItem(SELECTED_BOARD_KEY, selectedBoardId);
    } catch {
      /* private mode */
    }
  }, [selectedBoardId]);

  const { data: boards } = useBoards();
  const boardExists = !!selectedBoardId && !!boards?.some((b) => b.id === selectedBoardId);
  const { data: cards } = useBoardCards(boardExists ? selectedBoardId : null);

  const goToPathFinder = (target: string) => {
    setPathfinderPrefill(target);
    setActiveView("pathfinder");
  };

  const strategyTools = [
    { id: "kanban" as ActiveView, label: "Pipeline", desc: "Track engagement stages" },
    { id: "pathfinder" as ActiveView, label: "Path Finder", desc: "Warm paths through your network" },
    { id: "bill-influence" as ActiveView, label: "Bill Influence", desc: "Map bill stakeholders" },
  ];
  const referenceTools = [
    { id: "access" as ActiveView, label: "Access Map", desc: "Find the best path to a member" },
    { id: "power-grid" as ActiveView, label: "Power Grid", desc: "Member overview dashboard" },
  ];

  const renderToolButton = (v: { id: ActiveView; label: string; desc: string }) => (
    <button
      key={v.id}
      type="button"
      onClick={() => setActiveView(v.id)}
      className={BAND_FILTER}
      aria-pressed={activeView === v.id}
      title={v.desc}
      data-testid={`button-view-${v.id}`}
    >
      {STRATEGY_3D[v.id] && <Icon3D name={STRATEGY_3D[v.id]!} className="h-5 w-5" />}
      {v.label}
    </button>
  );

  const onPipeline = activeView === "kanban" && boardExists && !!cards;
  const targets = cards?.length ?? 0;
  const inOutreach = cards?.filter((c) => OUTREACH_STAGES.includes(c.stage)).length ?? 0;
  const connected = cards?.filter((c) => c.stage === "Connected").length ?? 0;
  const headerStats =
    boards && boards.length > 0
      ? ([
          { label: `${boards.length} strateg${boards.length === 1 ? "y" : "ies"}`, tone: "primary", testId: "stat-strategies" },
          onPipeline ? { label: `${targets} target${targets === 1 ? "" : "s"} on this one`, testId: "stat-targets" } : null,
          onPipeline && inOutreach > 0 ? { label: `${inOutreach} in outreach`, testId: "stat-outreach" } : null,
          onPipeline && connected > 0 ? { label: `${connected} connected`, testId: "stat-connected" } : null,
        ] as (HeaderStat | null)[]).filter((x): x is HeaderStat => x !== null)
      : undefined;

  return (
    <PageShell className="space-y-6">
      <PageHeader
        variant="band"
        icon="strategy"
        eyebrow="Reach"
        title={<span data-testid="text-strategy-page-title">Strategy Board</span>}
        description="Map the path to each office you need to reach and track every engagement from first research to a meeting."
        className="mb-0"
        stats={headerStats}
      >
        <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-white/10 p-1" role="group" aria-label="Strategy tools">
          {strategyTools.map(renderToolButton)}
          <span className="mx-1 hidden h-5 w-px bg-white/20 sm:block" aria-hidden />
          <span className="hidden px-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-white/50 sm:inline">Reference</span>
          {referenceTools.map(renderToolButton)}
        </div>
      </PageHeader>

      {activeView === "access" && <AccessMappingBoard />}
      {activeView === "kanban" && (
        <StrategyKanbanBoard onMapPath={goToPathFinder} selectedBoardId={selectedBoardId} setSelectedBoardId={setSelectedBoardId} />
      )}
      {activeView === "bill-influence" && <BillInfluenceView />}
      {activeView === "pathfinder" && <NetworkPathFinder prefill={pathfinderPrefill} />}
      {activeView === "power-grid" && <PowerGridDashboard />}
    </PageShell>
  );
}
