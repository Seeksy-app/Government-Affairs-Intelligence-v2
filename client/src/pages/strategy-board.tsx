import { staffDirectoryAvailable, staffNotice } from "@shared/source-policy";
import { useCallback, useState, useMemo, useEffect } from "react";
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
  Sparkles, MapPin, Loader2, Landmark, ListFilter, MoreHorizontal,
} from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { getAvatarUrl } from "@/lib/avatar-utils";
import type { StrategyBoard, StrategyCard, LegistormStaffer } from "@shared/schema";
import { SectionHeader } from "@/components/page-header";
import { Panel, PanelHead } from "@/components/workspace";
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
import { Link, useLocation, useSearch } from "wouter";
import { openAIChat } from "@/components/global-ai-chat";
import { AssistantMarkdown } from "@/components/ai-message-renderer";
import { SELECTED_BOARD_KEY, onShowBoard, useBoardCards, useBoards } from "@/lib/strategy";
import { ON_NAVY, StrategyFrame } from "@/components/strategy-map/strategy-frame";
import { MapResults, ObjectiveForm, useMapView } from "@/components/strategy-map/strategy-map-view";
import { mapKey } from "@/components/strategy-map/map-store";
import { useAuth } from "@/hooks/use-auth";
import { friendlyError } from "@/lib/api-errors";
import { trackedBillLabel, trackedBillUrl } from "@shared/bill-label";
import type { ReactNode } from "react";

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

type ActiveView = "map" | "access" | "kanban" | "bill-influence" | "pathfinder" | "power-grid";

// /strategy opens the Map; /strategy?view=pipeline (or another tool) links straight to it.
const VIEW_PARAM: Record<ActiveView, string> = {
  map: "map",
  kanban: "pipeline",
  pathfinder: "path-finder",
  "bill-influence": "bill-influence",
  access: "access-map",
  "power-grid": "power-grid",
};
const viewFrom = (search: string): ActiveView => {
  const param = new URLSearchParams(search).get("view");
  return (Object.keys(VIEW_PARAM) as ActiveView[]).find((v) => VIEW_PARAM[v] === param) ?? "map";
};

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

/** Five equal lanes; narrower screens scroll them inside the panel. */
const LANES = "relative grid grid-cols-[repeat(5,minmax(145px,1fr))] gap-3 overflow-x-auto p-3 max-[760px]:grid-cols-[repeat(5,180px)]";
const LANE = "flex min-w-0 flex-col rounded-md border border-t-[3px] bg-[#f0ece4] p-2 dark:bg-muted/40";

/** Notes on one line for a card's preview, without markdown marks. */
const plainNotes = (notes: string) =>
  notes.replace(/^\s*([-*_]\s*){3,}$/gm, "").replace(/^\s*(#{1,6}\s+|>\s?|[-*•]\s+)/gm, "").replace(/\*\*|__/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\s+/g, " ").trim();

function PipelineSkeleton() {
  return (
    <Panel>
      <div className={LANES} aria-busy="true" aria-label="Loading pipeline">
        {KANBAN_STAGES.map((stage) => (
          <div key={stage} className={`${LANE} min-h-[340px] ${STAGE_STYLES[stage]?.accent}`}>
            <Skeleton className="mb-3 mt-1 h-4 w-24" />
            <div className="space-y-2">
              <Skeleton className="h-24 w-full rounded-md" />
              <Skeleton className="h-24 w-full rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
// Stage identity follows the brand guide's accent-top card pattern: neutral
// surfaces, a single colored signal per column, progression cool → warm →
// resolved instead of a pastel rainbow.
const STAGE_STYLES: Record<string, { accent: string; dot: string }> = {
  "Identify":    { accent: "border-t-[#93a5b9]", dot: "bg-[#93a5b9]" },
  "Research":    { accent: "border-t-[#2981b2]", dot: "bg-[#2981b2]" },
  "Outreach":    { accent: "border-t-[#bf883e]", dot: "bg-[#bf883e]" },
  "In Progress": { accent: "border-t-[#344b68] dark:border-t-[#6f8fb8]", dot: "bg-[#344b68] dark:bg-[#6f8fb8]" },
  "Connected":   { accent: "border-t-[#4a8a6c]", dot: "bg-[#4a8a6c]" },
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
      action: staffDirectoryAvailable && !hasTargets ? { label: "Suggest", onClick: onSuggest, busy: suggesting } : undefined,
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
    <ol
      className="grid grid-cols-4 gap-px overflow-hidden rounded-lg border bg-border max-[760px]:grid-cols-2"
      aria-label="Steps for this strategy"
      data-testid="strategy-step-strip"
    >
      {steps.map((s, i) => {
        const isNext = i === nextIdx;
        const cell = s.done ? "border-t-[#438568] bg-card" : isNext ? "border-t-[#2878b0] bg-[#f1f7fc] dark:bg-primary/10" : "border-t-[#d4dce4] bg-card dark:border-t-border";
        const label = s.done ? "text-[#2f6e52] dark:text-emerald-300" : isNext ? "text-primary" : "text-muted-foreground";
        return (
          <li key={s.label} className={`min-w-0 border-t-[3px] px-[17px] py-3 max-[760px]:px-3 ${cell}`} aria-current={isNext ? "step" : undefined}>
            <p className={`text-[11px] font-bold uppercase tracking-[0.3px] ${label}`}>
              {s.done && <span aria-hidden>✓ </span>}
              Step {i + 1}
              {s.done ? " · Complete" : isNext ? " · Next action" : ""}
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <p className="text-[14px] font-bold">{s.label}</p>
              {s.action && !s.done && (
                <button
                  type="button"
                  className="text-[12px] font-semibold text-primary hover:underline disabled:opacity-60"
                  onClick={s.action.onClick}
                  disabled={s.action.busy}
                  data-testid={`step-action-${i + 1}`}
                >
                  {s.action.busy ? "Finding…" : s.action.label}
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function StrategyKanbanBoard({
  onMapPath,
  selectedBoardId,
  setSelectedBoardId,
  showNewBoard,
  setShowNewBoard,
}: {
  onMapPath: (target: string) => void;
  selectedBoardId: string | null;
  setSelectedBoardId: (id: string | null) => void;
  showNewBoard: boolean;
  setShowNewBoard: (open: boolean) => void;
}) {
  const { toast } = useToast();
  const [newBoardName, setNewBoardName] = useState("");
  const [newBoardDesc, setNewBoardDesc] = useState("");
  const [newBoardKeywords, setNewBoardKeywords] = useState("");
  const [addCardStage, setAddCardStage] = useState<string | null>(null);
  const [addCardSearch, setAddCardSearch] = useState("");
  const [dragCard, setDragCard] = useState<string | null>(null);
  const [addingKeyword, setAddingKeyword] = useState(false);
  const [newKeyword, setNewKeyword] = useState("");
  const [openCard, setOpenCard] = useState<StrategyCard | null>(null);
  const [showFilter, setShowFilter] = useState(false);
  const [filter, setFilter] = useState("");
  // A filter belongs to the strategy it was typed on.
  useEffect(() => {
    setFilter("");
    setShowFilter(false);
  }, [selectedBoardId]);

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
      // Wait for the list to include the new board, or the auto-select below
      // puts the previous one back.
      await queryClient.invalidateQueries({ queryKey: ["/api/strategy/boards"] });
      setSelectedBoardId(board.id);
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

  const filterText = filter.trim().toLowerCase();
  const matchesFilter = (card: StrategyCard) => {
    if (!filterText) return true;
    const meta = (card.entityMeta ?? {}) as Record<string, any>;
    return [card.entityName, card.entityType, card.priority, card.notes, meta.title, meta.office, meta.party, meta.chamber].some(
      (v) => typeof v === "string" && v.toLowerCase().includes(filterText),
    );
  };
  const matchCount = (cards ?? []).filter(matchesFilter).length;

  return (
    <div className="space-y-4">
      {selectedBoard && (
        <div className="flex items-start justify-between gap-x-6 gap-y-3 max-[760px]:flex-col">
          <div className="min-w-0">
            <h2 className="break-words text-[24px] font-bold leading-tight tracking-[-0.4px]" data-testid="text-kanban-title">
              {selectedBoard.name}
            </h2>
            <p className="mt-1 max-w-3xl text-[14px] text-muted-foreground">
              {(selectedBoard.description ?? "").split("Keywords:")[0].trim() ||
                "Move each target from Identify to Connected as your outreach progresses."}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Strategy keywords">
              {boardKeywords.map((keyword) => (
                <span
                  key={keyword}
                  className="inline-flex items-center gap-1 rounded bg-[#e9eef4] py-1 pl-2 pr-1 text-[12px] font-semibold leading-none text-[#3f5871] dark:bg-muted dark:text-foreground"
                >
                  {keyword}
                  <button
                    type="button"
                    className="rounded-sm p-0.5 opacity-70 hover:opacity-100"
                    onClick={() => updateKeywordsMutation.mutate(boardKeywords.filter((k) => k !== keyword))}
                    disabled={updateKeywordsMutation.isPending}
                    aria-label={`Remove keyword ${keyword}`}
                    data-testid={`remove-keyword-${keyword}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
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
                <button
                  type="button"
                  className="rounded bg-[#e9eef4] px-2 py-1.5 text-[12px] font-semibold leading-none text-[#3f5871] hover:bg-[#dbe4ed] dark:bg-muted dark:text-foreground"
                  onClick={() => setAddingKeyword(true)}
                  data-testid="button-add-keyword"
                >
                  + {boardKeywords.length > 0 ? "Add" : "Add keywords"}
                </button>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 max-[760px]:w-full">
            <Select value={selectedBoardId || ""} onValueChange={setSelectedBoardId}>
              <SelectTrigger className="w-[220px] bg-card text-[13px] font-semibold max-[760px]:w-full" aria-label="Strategy" data-testid="select-board">
                <SelectValue placeholder="Select a board" />
              </SelectTrigger>
              <SelectContent>
                {boards?.map((b) => (
                  <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              className="text-[13px]"
              onClick={() => suggestMutation.mutate()}
              disabled={!staffDirectoryAvailable || suggestMutation.isPending || boardKeywords.length === 0}
              title={!staffDirectoryAvailable ? staffNotice : boardKeywords.length === 0 ? "Add keywords to this board to enable suggestions" : undefined}
              data-testid="button-ai-suggest"
            >
              {suggestMutation.isPending ? <Loader2 className="animate-spin" /> : <UserPlus />}
              {suggestMutation.isPending ? "Finding…" : "Suggest targets"}
            </Button>
          </div>
        </div>
      )}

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
            <Button
              // Here, not in the mutation: skipped once this view is gone, so a
              // slow create can't close a dialog opened later.
              onClick={() => createBoardMutation.mutate(undefined, { onSuccess: () => setShowNewBoard(false) })}
              disabled={!newBoardName || createBoardMutation.isPending}
              data-testid="button-create-board"
            >
              Create Board
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!openCard} onOpenChange={(open) => { if (!open) setOpenCard(null); }}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="pr-6 text-left leading-snug">{openCard?.entityName}</DialogTitle>
          </DialogHeader>
          <AssistantMarkdown content={openCard?.notes ?? ""} />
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
        <Panel testId="panel-pipeline">
        <PanelHead
          size="lg"
          title="Engagement pipeline"
          description="Drag a target to the next stage, or use its ⋯ menu."
          action={
            <Button
              variant="outline"
              size="sm"
              className="text-[13px]"
              aria-expanded={showFilter}
              onClick={() => {
                if (showFilter) setFilter("");
                setShowFilter(!showFilter);
              }}
              data-testid="button-filter-targets"
            >
              <ListFilter />
              {showFilter ? "Clear filter" : "Filter"}
            </Button>
          }
        />
        {showFilter && (
          <div className="flex flex-wrap items-center gap-3 border-b px-[19px] py-3">
            <Input
              autoFocus
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Name, title, office or notes"
              aria-label="Filter targets"
              className="h-9 w-full max-w-xs"
              data-testid="input-filter-targets"
            />
            <p className="text-[12px] text-muted-foreground" role="status">
              {filterText ? `${matchCount} of ${cards.length} targets match` : `${cards.length} target${cards.length === 1 ? "" : "s"}`}
            </p>
          </div>
        )}
        <div className={LANES}>
          {KANBAN_STAGES.map((stage) => {
            const inStage = cards.filter((c) => c.stage === stage);
            const stageCards = inStage.filter(matchesFilter).sort((a, b) => (a.position || 0) - (b.position || 0));
            return (
              <div
                key={stage}
                className={`${LANE} min-h-[340px] transition-shadow ${STAGE_STYLES[stage]?.accent || "border-t-border"}`}
                onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("ring-2", "ring-inset", "ring-primary"); }}
                onDragLeave={(e) => { e.currentTarget.classList.remove("ring-2", "ring-inset", "ring-primary"); }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.remove("ring-2", "ring-inset", "ring-primary");
                  if (dragCard) {
                    moveCardMutation.mutate({ cardId: dragCard, stage });
                    setDragCard(null);
                  }
                }}
                data-testid={`kanban-column-${stage.toLowerCase().replace(/\s+/g, "-")}`}
              >
                <div className="mb-2 flex items-center justify-between gap-2 px-1 pt-0.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full max-[1100px]:hidden ${STAGE_STYLES[stage]?.dot || "bg-muted-foreground"}`} aria-hidden />
                    <h3 className="truncate text-[14px] font-bold tracking-[-0.2px] max-[1100px]:text-[13px]">{stage}</h3>
                  </div>
                  {/* Always the stage's real total, filter or not. */}
                  <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full border bg-card px-1.5 text-[12px] font-bold tabular-nums">
                    {inStage.length}
                    <span className="sr-only"> target{inStage.length === 1 ? "" : "s"}</span>
                  </span>
                </div>

                <div className="space-y-2">
                  {stageCards.length === 0 && (
                    <div className="flex min-h-[84px] items-center rounded-md border border-[#cfd9e3] px-3 text-[12px] text-muted-foreground dark:border-border">
                      {inStage.length > 0 ? "No matches in this stage" : "No targets in this stage"}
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
                        className={`group cursor-grab rounded-md border bg-card p-[11px] transition hover:border-primary/50 active:cursor-grabbing ${dragCard === card.id ? "opacity-50" : ""}`}
                        data-testid={`card-kanban-${card.id}`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <div className="min-w-0">
                            <p className="line-clamp-3 break-words text-[13px] font-bold leading-snug text-foreground">{card.entityName}</p>
                            {meta.title && <p className="mt-0.5 line-clamp-2 text-[12px] text-muted-foreground">{meta.title}</p>}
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
                                disabled={!card.entityId || addToContactsMutation.isPending}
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
                          <p className="mt-2 flex min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground">
                            <Landmark className="h-3 w-3 shrink-0" aria-hidden />
                            <span className="truncate" title={meta.office}>{meta.office}</span>
                          </p>
                        )}
                        {card.notes && (
                          <button
                            type="button"
                            className="mt-2 block w-full border-l-2 border-primary/30 pl-2 text-left text-xs text-muted-foreground hover:text-foreground"
                            onClick={() => setOpenCard(card)}
                            aria-label={`Read the notes on ${card.entityName}`}
                            data-testid={`button-read-notes-${card.id}`}
                          >
                            <span className="line-clamp-3">{plainNotes(card.notes)}</span>
                          </button>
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
                      className="mt-2 w-full border-dashed border-[#b9c6d3] text-[12px] text-muted-foreground hover:text-foreground dark:border-border"
                      aria-label={`Add target to ${stage}`}
                      onClick={() => {
                        setAddCardStage(stage);
                        // Seed the search with the board's first keyword so
                        // relevant staffers appear before any typing.
                        if (boardKeywords[0]) setAddCardSearch(boardKeywords[0]);
                      }}
                      data-testid={`button-add-card-${stage.toLowerCase().replace(/\s+/g, "-")}`}
                    >
                      <Plus className="!size-3" /> Add target
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Add to {stage}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                      <Input
                        disabled={!staffDirectoryAvailable} placeholder={staffDirectoryAvailable ? "Search staffers..." : "Staff search paused"}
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
        </Panel>
      )}
    </div>
  );
}

// ── Shared helpers for Path Finder and Bill Influence ─────────────────────

type SourceLink = { url: string; title: string | null };
type PlanStep = { title: string; body: string };

/** Split the model's "1. **Title.** Body" plan into an overview and steps. */
function parsePlan(text: string): { intro: string[]; steps: PlanStep[] } {
  const intro: string[] = [];
  const steps: PlanStep[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/^#+\s*/, "").trim();
    if (!line) continue;
    const m = line.match(/^(\d+)[.)]\s+(.*)$/);
    if (m) {
      const t = m[2].match(/^\*\*(.+?)\*\*[:.]?\s*(.*)$/);
      steps.push(t ? { title: t[1].replace(/[.:]$/, ""), body: t[2] } : { title: "", body: m[2] });
    } else if (steps.length > 0) {
      const last = steps[steps.length - 1];
      last.body = `${last.body} ${line.replace(/^[-*•]\s*/, "")}`.trim();
    } else {
      intro.push(line);
    }
  }
  return { intro, steps };
}

/** Bold (**x**) and citations ([n]) → clickable source numbers. */
function renderRich(text: string, sources: SourceLink[]) {
  return text.split(/(\*\*[^*]+\*\*|\[\d+\])/).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const c = part.match(/^\[(\d+)\]$/);
    if (c) {
      const src = sources[Number(c[1]) - 1];
      if (!src) return null;
      return (
        <a
          key={i}
          href={src.url}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-primary/10 px-1 align-super text-[10px] font-bold text-primary no-underline hover:bg-primary/20"
          title={src.title || hostOf(src.url)}
          aria-label={`Source ${c[1]}: ${src.title || hostOf(src.url)} (opens in a new tab)`}
        >
          {c[1]}
        </a>
      );
    }
    return part;
  });
}

const stripCitations = (s: string) => s.replace(/\s*\[\d+\]/g, "").replace(/\*\*/g, "");

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

// People ("Rep. Lloyd Smucker") and bills ("Workforce Reentry Act (H.R. 1633)")
// named in a step become one-click next actions.
const PERSON_RE = /\b(Rep\.|Sen\.|Senator|Representative|Del\.)\s+([A-Z][\w'’.-]+(?:\s+[A-Z][\w'’.-]+){0,2})/g;
const BILL_RE = /\b((?:[A-Z][\w'’-]*\s+){1,7}Act)(?:\s+of\s+\d{4})?(?:\s*\((H\.\s?R\.|S\.)\s*(\d+)\))?/g;

function entitiesIn(text: string) {
  const people = new Map<string, string>();
  for (const m of Array.from(text.matchAll(PERSON_RE))) {
    const name = m[2].replace(/[.,]$/, "");
    const prefix = m[1].startsWith("Sen") ? "Sen." : m[1] === "Del." ? "Del." : "Rep.";
    people.set(name, `${prefix} ${name}`);
  }
  const bills = new Map<string, string>();
  for (const m of Array.from(text.matchAll(BILL_RE))) {
    const name = m[1].replace(/^(The|A|An|Use|Under|Through|Support|Back)\s+/, "").trim();
    if (name.split(" ").length < 2) continue;
    bills.set(name, m[2] && m[3] ? `${m[2].replace(/\s/g, "")} ${m[3]}` : name);
  }
  return {
    people: Array.from(people.entries()).slice(0, 2).map(([name, label]) => ({ name, label })),
    bills: Array.from(bills.entries()).slice(0, 1).map(([name, query]) => ({ name, query })),
  };
}

// Saved Path Finder / Access Map searches, per firm.
function useSavedViews(view: string) {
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
  const save = useMutation({
    mutationFn: async ({ name, params }: { name: string; params: Record<string, unknown> }) =>
      (await apiRequest("POST", "/api/strategy/saved-views", { view, name, params })).json(),
    onSuccess: (_d, v) => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategy/saved-views", view] });
      toast({ title: `Saved "${v.name}"`, description: "It's in the Saved list above the search box." });
    },
    onError: (error: Error) => toast({ title: "Couldn't save", description: error.message, variant: "destructive" }),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => apiRequest("DELETE", `/api/strategy/saved-views/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/strategy/saved-views", view] }),
  });
  return { savedViews, save, remove };
}

type CongressBillResult = {
  congress: number;
  type: string;
  number: number | string;
  title: string;
  latestAction?: { actionDate?: string; text?: string };
  sponsors?: Array<{ fullName?: string; firstName?: string; lastName?: string; party?: string; state?: string }>;
};

const billLabel = (b: { type: string; number: number | string }) =>
  trackedBillLabel({ congress: 0, billType: b.type.toLowerCase(), billNumber: Number(b.number) });

/** "Lloyd Smucker" — the form the staff directory uses for member names. */
function sponsorName(b: CongressBillResult): { search: string; label: string } | null {
  const s = b.sponsors?.[0];
  if (!s) return null;
  const plain = s.firstName && s.lastName ? `${s.firstName} ${s.lastName}` : (s.fullName || "").replace(/^(Rep|Sen|Del)\.\s*/, "").replace(/\s*\[.*\]$/, "");
  const chamberPrefix = /^Sen\./.test(s.fullName || "") ? "Sen." : "Rep.";
  const tag = s.party && s.state ? ` (${s.party}-${s.state})` : "";
  return { search: plain, label: `${chamberPrefix} ${plain}${tag}` };
}

function BillInfluenceView({ prefill, onMapPath }: { prefill?: string | null; onMapPath: (target: string) => void }) {
  const [billSearch, setBillSearch] = useState(prefill ?? "");
  const [term, setTerm] = useState(prefill?.trim() ?? "");
  const [selected, setSelected] = useState<CongressBillResult | null>(null);

  useEffect(() => {
    if (prefill) {
      setBillSearch(prefill);
      setTerm(prefill.trim());
      setSelected(null);
    }
  }, [prefill]);

  // Wait for a pause in typing: each search reads Congress.gov and GovInfo.
  useEffect(() => {
    const t = setTimeout(() => setTerm(billSearch.trim()), 450);
    return () => clearTimeout(t);
  }, [billSearch]);

  const searchQuery = useQuery<CongressBillResult[]>({
    queryKey: ["/api/strategy/bill-search", term],
    queryFn: async () => {
      const res = await fetch(`/api/strategy/bill-search?q=${encodeURIComponent(term)}`, { credentials: "include" });
      if (!res.ok) throw new Error("search failed");
      return res.json();
    },
    enabled: term.length >= 2 && !selected,
    staleTime: 60000,
  });
  const results = searchQuery.data ?? [];
  const typing = billSearch.trim() !== term;

  const selectedId = selected ? `${selected.type}${selected.number}` : null;
  const influenceQuery = useQuery<{ staffers: any[]; aiStrategy: string }>({
    queryKey: ["/api/strategy/bill-influence", selectedId],
    queryFn: async () => {
      const res = await fetch(
        `/api/strategy/bill-influence?billId=${encodeURIComponent(String(selected!.number))}&billLabel=${encodeURIComponent(selected!.title)}`,
        { credentials: "include" },
      );
      if (!res.ok) throw new Error("Failed to fetch influence data");
      return res.json();
    },
    enabled: !!selected,
    staleTime: 60000,
  });

  const sponsor = selected ? sponsorName(selected) : null;
  const officeQuery = useQuery<{ staffers: LegistormStaffer[] }>({
    queryKey: ["/api/legistorm/staffers", "sponsor-office", sponsor?.search],
    queryFn: async () => {
      const res = await fetch(`/api/legistorm/staffers?q=${encodeURIComponent(sponsor!.search)}&limit=40`, { credentials: "include" });
      if (!res.ok) throw new Error("staff search failed");
      return res.json();
    },
    enabled: staffDirectoryAvailable && !!sponsor?.search,
    staleTime: 300000,
  });
  const officeStaff = useMemo(
    () =>
      (officeQuery.data?.staffers ?? [])
        .filter((s) => (s.currentMemberName || "").toLowerCase() === sponsor?.search.toLowerCase())
        .sort((a, b) => getInfluenceScore(b.currentTitle || "").score - getInfluenceScore(a.currentTitle || "").score)
        .slice(0, 6),
    [officeQuery.data, sponsor?.search],
  );

  return (
    <div className="space-y-6">
      <ToolIntro
        title="Bill Influence"
        testId="text-bill-influence-title"
        what="Pick a bill to see who's behind it, the sponsor's senior staff, and the people your firm has linked to it."
        how="Search by name, topic or number: Workforce Reentry Act, reentry, or H.R. 1633."
      />

      <div className="rounded-xl border bg-card p-4 shadow-sm">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Bill name, topic or number"
            value={billSearch}
            onChange={(e) => {
              setBillSearch(e.target.value);
              setSelected(null);
            }}
            className="h-11 pl-9 text-[15px]"
            data-testid="input-bill-search"
          />
          {(typing || searchQuery.isFetching) && term.length >= 2 && !selected && (
            <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Searching" />
          )}
        </div>

        {!selected && term.length >= 2 && !typing && (
          <div className="mt-3">
            {searchQuery.isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-lg" />
                ))}
              </div>
            ) : searchQuery.isError ? (
              <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                The bill search didn't answer just now. Try again in a moment.
              </p>
            ) : results.length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground" data-testid="text-bill-no-match">
                No bills in this Congress match "{term}". Try fewer words, or a number like H.R. 1633.
              </p>
            ) : (
              <ul className="divide-y overflow-hidden rounded-lg border">
                {results.map((b, idx) => {
                  const sp = sponsorName(b);
                  return (
                    <li key={`${b.type}${b.number}`}>
                      <button
                        type="button"
                        className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-muted/50"
                        onClick={() => {
                          setSelected(b);
                          setBillSearch(b.title);
                        }}
                        data-testid={`button-select-bill-${idx}`}
                      >
                        <span className="mt-0.5 shrink-0 rounded-md border px-1.5 py-0.5 text-xs font-bold tabular-nums">{billLabel(b)}</span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-foreground">{b.title}</span>
                          <span className="block text-xs text-muted-foreground">
                            {sp ? `Sponsor: ${sp.label}` : `${b.congress}th Congress`}
                            {b.latestAction?.text ? ` · ${b.latestAction.text.slice(0, 90)}` : ""}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {selected && (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card p-5 shadow-sm" data-testid="card-selected-bill">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.08em] text-primary">
                  {billLabel(selected)} · {selected.congress}th Congress
                </p>
                <h3 className="mt-1 text-xl font-bold tracking-tight text-foreground">{selected.title}</h3>
                {sponsor && <p className="mt-1 text-sm text-foreground/80">Sponsor: {sponsor.label}</p>}
                {selected.latestAction?.text && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Latest: {selected.latestAction.text}
                    {selected.latestAction.actionDate ? ` (${selected.latestAction.actionDate})` : ""}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {sponsor && (
                <Button onClick={() => onMapPath(sponsor.search)} data-testid="button-map-sponsor">
                  <Target className="mr-1.5 h-4 w-4" />
                  Map a path to {sponsor.label.replace(/\s*\(.*\)$/, "")}
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() =>
                  openAIChat(
                    `Who should I talk to about ${billLabel(selected)}, the ${selected.title}? Give me the sponsor and cosponsors, the committee it sits in and its key staff, and the outside groups backing or opposing it.`,
                  )
                }
              >
                <Sparkles className="mr-1.5 h-4 w-4" />
                Who else should I talk to?
              </Button>
              <Button variant="ghost" asChild>
                <a
                  href={trackedBillUrl({ congress: selected.congress, billType: selected.type.toLowerCase(), billNumber: Number(selected.number) })}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Congress.gov
                  <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </a>
              </Button>
            </div>
          </div>

          {sponsor && (
            <section>
              <SectionHeader
                title="The sponsor's senior staff"
                count={staffDirectoryAvailable && officeQuery.data ? officeStaff.length : null}
                description="Usually the fastest way in. From our saved staff directory (March 2026)."
              />
              {!staffDirectoryAvailable || officeQuery.isError ? (
                <p role="status" className="p-3 text-sm">{!staffDirectoryAvailable ? staffNotice : "Office staff unavailable. Check the official office directory."}</p>
              ) : officeQuery.isLoading ? (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-20 w-full rounded-xl" />
                  ))}
                </div>
              ) : officeStaff.length === 0 ? (
                <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                  We don't have staff on file for this office. Map a path to the sponsor to see other routes in.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {officeStaff.map((s) => {
                    const inf = getInfluenceScore(s.currentTitle || "");
                    return (
                      <div key={s.legistormId} className="flex items-start gap-3 rounded-xl border bg-card p-4 shadow-sm">
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${inf.pillClass}`}>{inf.label}</span>
                        <div className="min-w-0">
                          <Link href={`/staffers?staffer=${s.legistormId}`} className="font-semibold text-foreground hover:underline">
                            {s.fullName}
                          </Link>
                          <p className="text-xs text-muted-foreground">{s.currentTitle}</p>
                          {s.email && (
                            <a href={`mailto:${s.email}`} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                              <Mail className="h-3 w-3" />
                              {s.email}
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          <section>
            <SectionHeader
              title="Staff your firm has linked to this bill"
              count={influenceQuery.data ? influenceQuery.data.staffers.length : null}
            />
            {influenceQuery.isLoading ? (
              <Skeleton className="h-20 w-full rounded-xl" />
            ) : influenceQuery.isError ? (
              <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">We couldn't load your firm's links just now.</p>
            ) : (influenceQuery.data?.staffers.length ?? 0) === 0 ? (
              <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                None yet. When your team links staffers to bills on{" "}
                <Link href="/bill-mapping" className="font-semibold text-primary hover:underline">
                  Bill Mapping
                </Link>
                , they show here.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {influenceQuery.data!.staffers.map((s: any, idx: number) => (
                  <div key={idx} className="rounded-xl border bg-card p-4 shadow-sm" data-testid={`card-bill-staffer-${idx}`}>
                    <p className="text-sm font-semibold">{s.stafferName}</p>
                    <p className="text-xs text-muted-foreground">{s.positionTitle}</p>
                    {s.role && <Badge variant="secondary" className="mt-1 text-xs">{s.role}</Badge>}
                    {s.positionMemberName && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                        <User className="h-3 w-3" /> {s.positionMemberName}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
            {influenceQuery.data?.aiStrategy && (
              <div className="mt-3 rounded-xl border bg-card p-5 text-[15px] leading-relaxed shadow-sm" data-testid="text-bill-ai-strategy">
                <p className="mb-2 font-semibold">How to use these links</p>
                <div className="whitespace-pre-wrap">{renderMarkdown(influenceQuery.data.aiStrategy)}</div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

/** Plain-language header for each Strategy Board tool: what it is, how to use it. */
function ToolIntro({ title, what, how, testId }: { title: string; what: string; how?: string; testId?: string }) {
  return (
    <div>
      <h2 className="text-lg font-semibold" data-testid={testId}>
        {title}
      </h2>
      <p className="text-sm text-foreground/80">{what}</p>
      {how && <p className="mt-0.5 text-sm text-muted-foreground">{how}</p>}
    </div>
  );
}

function NetworkPathFinder({
  prefill,
  onLookUpBill,
  onOpenPipeline,
}: {
  prefill?: string | null;
  onLookUpBill: (query: string) => void;
  onOpenPipeline: () => void;
}) {
  const [targetInput, setTargetInput] = useState("");
  const [searched, setSearched] = useState("");
  const [pathResult, setPathResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const { savedViews, save, remove } = useSavedViews("pathfinder");
  const { data: boards } = useBoards();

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
    if (targetOverride) setTargetInput(targetOverride);
    setLoading(true);
    try {
      const res = await fetch(`/api/strategy/find-path`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ target }),
      });
      if (!res.ok) throw new Error("We couldn't map a path just now. Try again in a moment.");
      setPathResult(await res.json());
      setSearched(target);
    } catch (err: any) {
      toast({ title: "No path yet", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const plan = useMemo(() => parsePlan(pathResult?.aiRecommendation || ""), [pathResult]);
  const sources: SourceLink[] = pathResult?.sources ?? [];
  const alreadySaved = savedViews?.some((v) => v.name === searched) ?? false;

  const addToStrategy = useMutation({
    mutationFn: async (board: StrategyBoard) => {
      const name = searched.length > 90 ? `${searched.slice(0, 87).trimEnd()}…` : searched;
      const notes = plan.steps.length
        ? `Path Finder plan:\n${plan.steps.map((s, i) => `${i + 1}. ${stripCitations(s.title || s.body)}`).join("\n")}`
        : undefined;
      await apiRequest("POST", `/api/strategy/boards/${board.id}/cards`, {
        entityType: "goal",
        entityId: `pathfinder:${name.toLowerCase()}`.slice(0, 200),
        entityName: name,
        entityMeta: { title: "From Path Finder" },
        stage: "Identify",
        notes,
      });
      return board;
    },
    onSuccess: (board) => {
      queryClient.invalidateQueries({ queryKey: ["/api/strategy/boards", board.id, "cards"] });
      toast({ title: `Added to ${board.name}`, description: "It's in the Identify column, with these steps in its notes." });
    },
    onError: (error: Error) => toast({ title: "Couldn't add it", description: friendlyError(error), variant: "destructive" }),
  });

  const askHow = (step: PlanStep) =>
    openAIChat(
      `I'm working on: "${searched}". One step in my plan is: "${stripCitations(`${step.title}. ${step.body}`)}" Walk me through doing it: exactly who to contact (names, offices and emails from the staff directory where you have them), and a short first message I could send.`,
    );

  const hasAnything =
    !!pathResult &&
    (plan.steps.length > 0 ||
      plan.intro.length > 0 ||
      pathResult.networkPaths?.length ||
      pathResult.directStaffers?.length ||
      pathResult.committeeConnections?.length);

  return (
    <div className="space-y-6">
      <ToolIntro
        title="Path Finder"
        testId="text-pathfinder-title"
        what="Tell us who you need to reach, or what you're trying to do, and we lay out the route: warm introductions through people your firm knows, the right staff, and a step-by-step plan."
      />

      <div className="rounded-xl border bg-card p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Target className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Who do you need to reach? e.g. Rep. Lloyd Smucker, or the Education and Workforce Committee"
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              className="h-11 pl-9 text-[15px]"
              onKeyDown={(e) => e.key === "Enter" && findPath()}
              data-testid="input-pathfinder-target"
            />
          </div>
          <Button className="h-11" onClick={() => findPath()} disabled={loading || !targetInput.trim()} data-testid="button-find-path">
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
            Find path
          </Button>
        </div>
        {(savedViews?.length ?? 0) > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Saved:</span>
            {savedViews!.map((v) => (
              <Badge
                key={v.id}
                variant="outline"
                className="cursor-pointer gap-1.5 py-1 pl-2.5 pr-1.5 hover-elevate"
                onClick={() => findPath(v.params?.target)}
                data-testid={`saved-view-${v.id}`}
              >
                {v.name}
                <button
                  type="button"
                  className="opacity-50 hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    remove.mutate(v.id);
                  }}
                  aria-label={`Delete saved search ${v.name}`}
                  data-testid={`delete-saved-view-${v.id}`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}
      </div>

      {loading && (
        <div className="space-y-3" aria-live="polite">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Mapping the route: your contacts, the office's staff, and current reporting…
          </div>
          <Skeleton className="h-28 w-full rounded-xl" />
          <div className="grid gap-3 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32 w-full rounded-xl" />
            ))}
          </div>
        </div>
      )}

      {pathResult && !loading && !hasAnything && (
        <div className="rounded-xl border bg-card shadow-sm">
          <EmptyState
            icon={Network}
            title="No route found yet"
            description="Try a member's full name (Rep. Lloyd Smucker), their office, or a committee."
          />
        </div>
      )}

      {pathResult && !loading && hasAnything && (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card p-5 shadow-sm" data-testid="card-path-summary">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-primary">Your path</p>
            <h3 className="mt-1 text-xl font-bold leading-snug tracking-tight text-foreground">{searched}</h3>
            {plan.intro.length > 0 && (
              <p className="mt-2 text-[15px] leading-relaxed text-foreground/85">{renderRich(plan.intro.join(" "), sources)}</p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => save.mutate({ name: searched, params: { target: searched } })}
                disabled={alreadySaved || save.isPending}
                data-testid="button-save-view"
              >
                <Star className={`mr-1.5 h-4 w-4 ${alreadySaved ? "fill-current text-amber-500" : ""}`} />
                {alreadySaved ? "Saved" : "Save this search"}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button data-testid="button-add-to-strategy">
                    <Plus className="mr-1.5 h-4 w-4" />
                    Add to a strategy
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-64">
                  <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground">
                    Adds it to Identify, with the steps as notes
                  </DropdownMenuLabel>
                  {(boards ?? []).map((b) => (
                    <DropdownMenuItem key={b.id} onClick={() => addToStrategy.mutate(b)} disabled={addToStrategy.isPending}>
                      {b.name}
                    </DropdownMenuItem>
                  ))}
                  {(boards ?? []).length > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuItem onClick={onOpenPipeline}>
                    <Plus className="mr-2 h-4 w-4" />
                    {(boards ?? []).length > 0 ? "Start a new strategy" : "Start your first strategy"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                variant="ghost"
                onClick={() => openAIChat(`Help me plan this: "${searched}". Who exactly should I contact first, and what should I send them?`)}
              >
                <Sparkles className="mr-1.5 h-4 w-4" />
                Ask the Research assistant
              </Button>
            </div>
          </div>

          {plan.steps.length > 0 && (
            <section>
              <SectionHeader title="Steps" count={plan.steps.length} description="Each one has a next action: open it, map it, or ask how." />
              <ol className="grid gap-3 md:grid-cols-2" data-testid="text-path-ai-recommendation">
                {plan.steps.map((step, i) => {
                  const { people, bills } = entitiesIn(`${step.title} ${step.body}`);
                  return (
                    <li key={i} className="flex flex-col rounded-xl border bg-card p-5 shadow-sm" data-testid={`path-step-${i}`}>
                      <div className="flex items-start gap-3">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#14253D] text-sm font-bold text-white dark:bg-[#078ACB]">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          {step.title && <p className="text-[15px] font-semibold leading-snug text-foreground">{renderRich(step.title, sources)}</p>}
                          <p className="mt-1 text-[15px] leading-relaxed text-foreground/85">{renderRich(step.body, sources)}</p>
                        </div>
                      </div>
                      <div className="mt-auto flex flex-wrap gap-2 pl-11 pt-4">
                        {people.map((p) => (
                          <Button key={p.name} size="sm" variant="outline" className="h-8" onClick={() => findPath(p.label)}>
                            <Target className="mr-1.5 h-3.5 w-3.5" />
                            Path to {p.label}
                          </Button>
                        ))}
                        {bills.map((b) => (
                          <Button key={b.name} size="sm" variant="outline" className="h-8" onClick={() => onLookUpBill(b.query)}>
                            <FileText className="mr-1.5 h-3.5 w-3.5" />
                            Look up {b.name.length > 34 ? `${b.name.slice(0, 32)}…` : b.name}
                          </Button>
                        ))}
                        <Button size="sm" variant="ghost" className="h-8 text-primary" onClick={() => askHow(step)}>
                          <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                          How do I do this?
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          {plan.steps.length === 0 && pathResult.aiRecommendation && plan.intro.length === 0 && (
            <div className="whitespace-pre-wrap rounded-xl border bg-card p-5 text-[15px] leading-relaxed shadow-sm">
              {renderRich(pathResult.aiRecommendation, sources)}
            </div>
          )}

          {sources.length > 0 && (
            <details className="group rounded-xl border bg-card px-5 py-3 shadow-sm">
              <summary className="cursor-pointer text-sm font-semibold text-foreground">
                Sources ({sources.length})
              </summary>
              <ol className="mt-2 space-y-1.5 pb-1 text-sm">
                {sources.map((s, i) => (
                  <li key={s.url} className="flex gap-2">
                    <span className="w-5 shrink-0 text-right font-bold tabular-nums text-primary">{i + 1}</span>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate text-foreground hover:underline">
                      {s.title || hostOf(s.url)}
                      <span className="ml-1.5 text-xs text-muted-foreground">{hostOf(s.url)}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </details>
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

        </div>
      )}
    </div>
  );
}

function PowerGridDashboard({ onMapPath }: { onMapPath: (target: string) => void }) {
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
      <ToolIntro
        title="Power Grid"
        testId="text-power-grid-title"
        what="Every member's office at a glance: how many staff they have and who their senior people are. Use it to size up an office before you reach out."
      />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border bg-muted/30 px-4 py-3 text-xs text-muted-foreground" data-testid="power-grid-legend">
        <span className="font-semibold text-foreground">How to read a card</span>
        <span>
          <span className="font-semibold text-foreground">Staff</span> = staffers we have on file for the office
        </span>
        <span>
          <span className="font-semibold text-foreground">Score</span> = how much sway a title usually carries: Chief of Staff 95, Legislative Director 90, Legislative Assistant 65
        </span>
        <span>From our saved staff directory (March 2026)</span>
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
                  <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                    <Button size="sm" variant="outline" className="h-8" onClick={() => onMapPath(member.memberName)}>
                      <Target className="mr-1.5 h-3.5 w-3.5" />
                      Map a path
                    </Button>
                    <Button size="sm" variant="ghost" className="h-8" asChild>
                      <Link href={`/staffers?q=${encodeURIComponent(member.memberName)}`}>
                        <Users className="mr-1.5 h-3.5 w-3.5" />
                        All staff
                      </Link>
                    </Button>
                  </div>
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
  // The Map is home: start from an objective, compare routes, and save the one
  // you choose to the Pipeline. The address holds the view, never the objective.
  const [, navigate] = useLocation();
  const activeView = viewFrom(useSearch());
  const setActiveView = useCallback(
    (view: ActiveView) => {
      if (viewFrom(window.location.search) !== view) navigate(view === "map" ? "/strategy" : `/strategy?view=${VIEW_PARAM[view]}`);
    },
    [navigate],
  );
  // Each person's work in each firm is kept apart, so an admin who switches
  // firms never sees the last one's objective.
  const { user } = useAuth();
  const { data: lastRole, isFetching: roleChanging, isError: roleFailed, refetch: retryRole } = useQuery<{ impersonatingClientId?: string; clientId?: string }>({ queryKey: ["/api/user/role"] });
  // A failed check keeps the last answer, which may be the firm just left.
  const role = roleFailed ? undefined : lastRole;
  const mapView = useMapView(mapKey(user?.id, role?.impersonatingClientId ?? role?.clientId));
  const [pathfinderPrefill, setPathfinderPrefill] = useState<string | null>(null);
  const [billPrefill, setBillPrefill] = useState<string | null>(null);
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

  // "View it" in the Research assistant, after adding to a strategy.
  useEffect(
    () =>
      onShowBoard((boardId) => {
        setSelectedBoardId(boardId);
        setActiveView("kanban");
      }),
    [setActiveView],
  );

  // "New board" sits in the page header, so it works from every tool.
  const [showNewBoard, setShowNewBoard] = useState(false);

  const { data: boards } = useBoards();
  const boardExists = !!selectedBoardId && !!boards?.some((b) => b.id === selectedBoardId);
  const { data: cards } = useBoardCards(boardExists ? selectedBoardId : null);

  // Each tool hands off to the next: a bill's sponsor → Path Finder, a bill
  // named in a Path Finder step → Bill Influence. A fresh object each time so
  // the same target twice still re-runs.
  const goToPathFinder = (target: string) => {
    setPathfinderPrefill(null);
    requestAnimationFrame(() => setPathfinderPrefill(target));
    setActiveView("pathfinder");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const goToBill = (query: string) => {
    setBillPrefill(null);
    requestAnimationFrame(() => setBillPrefill(query));
    setActiveView("bill-influence");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const tools: { id: ActiveView; label: string; desc: string }[] = [
    { id: "map", label: "Map", desc: "Start with an objective and compare the routes to it." },
    { id: "kanban", label: "Pipeline", desc: "Your strategies: the offices you're working on, from first research to a meeting." },
    { id: "pathfinder", label: "Path Finder", desc: "The route to a person or office: warm introductions, the right staff, and a step-by-step plan." },
    { id: "bill-influence", label: "Bill Influence", desc: "Who's behind a bill: the sponsor, their senior staff, and the people your firm has linked to it." },
    // Look-ups: browse the directory without starting a plan.
    { id: "access", label: "Access Map", desc: "Browse an office's staff and how to reach them, without starting a plan." },
    { id: "power-grid", label: "Power Grid", desc: "Every member's office at a glance: staff size and senior people." },
  ];

  const onPipeline = activeView === "kanban" && boardExists && !!cards;
  const targets = cards?.length ?? 0;
  const inOutreach = cards?.filter((c) => OUTREACH_STAGES.includes(c.stage)).length ?? 0;
  const connected = cards?.filter((c) => c.stage === "Connected").length ?? 0;
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const counts = boards?.length
    ? [
        { id: "stat-strategies", text: plural(boards.length, "strategy", "strategies") },
        ...(onPipeline
          ? [
              { id: "stat-targets", text: `${plural(targets, "target")} on this one` },
              ...(inOutreach > 0 ? [{ id: "stat-outreach", text: `${inOutreach} in outreach` }] : []),
              ...(connected > 0 ? [{ id: "stat-connected", text: `${connected} connected` }] : []),
            ]
          : []),
      ]
    : [];

  if (activeView === "map") {
    return (
      <StrategyFrame
        eyebrow="Strategy workspace"
        title="What do you need to accomplish?"
        description="Start with the outcome. We'll look for the people, information and possible paths."
        action={
          <Button variant="outline" className={ON_NAVY} onClick={() => setActiveView("kanban")} data-testid="button-saved-strategies">
            Saved strategies
          </Button>
        }
        tools={tools}
        active="map"
        onTool={(id) => setActiveView(id as ActiveView)}
        // Wait until we know which firm this is, or the first words typed
        // would be kept under the wrong one and seem to vanish.
        header={
          roleChanging ? (
            <div className="mt-4 h-[118px]" role="status" aria-label="Loading your workspace" />
          ) : role ? (
            <ObjectiveForm view={mapView} />
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-white/30 px-5 py-4 text-[14px] text-white" role="alert" data-testid="map-no-firm">
              We couldn't load your workspace, so there's nowhere to keep an objective yet.
              <Button variant="outline" className={ON_NAVY} onClick={() => void retryRole()} data-testid="button-retry-workspace">
                Try again
              </Button>
            </div>
          )
        }
      >
        {!roleChanging && role && (
          <MapResults
            view={mapView}
            boards={boards ?? []}
            onOpenBoard={(id) => {
              setSelectedBoardId(id);
              setActiveView("kanban");
            }}
          />
        )}
      </StrategyFrame>
    );
  }

  return (
    <StrategyFrame
      eyebrow="From research to relationships"
      title="Strategy Board"
      description="Find the right offices. Build relationships. Track every engagement."
      action={
        <Button
          variant="outline"
          className={ON_NAVY}
          onClick={() => {
            setActiveView("kanban");
            setShowNewBoard(true);
          }}
          data-testid="button-new-board"
        >
          <Plus /> New board
        </Button>
      }
      tools={tools}
      active={activeView}
      onTool={(id) => setActiveView(id as ActiveView)}
      header={
        counts.length > 0 && (
          <p className="mt-2 text-[13px] font-medium text-white">
            {counts.map((c, i) => (
              <span key={c.id}>
                {i > 0 && " · "}
                <span data-testid={c.id}>{c.text}</span>
              </span>
            ))}
          </p>
        )
      }
    >
      {/* The Pipeline speaks for itself; the other tools say what they're for. */}
      {activeView !== "kanban" && (
        <p className="mb-5 text-[14px] text-muted-foreground" data-testid="text-tool-desc">
          {tools.find((t) => t.id === activeView)?.desc}
        </p>
      )}

      {!staffDirectoryAvailable && <p role="status" className="rounded-lg border bg-card p-3 text-sm">{staffNotice} <a className="underline" href="/network">Browse members</a> · <a className="underline" href="/strategy">Use the public-source map</a></p>}
      {staffDirectoryAvailable && activeView === "access" && <AccessMappingBoard />}
      {activeView === "kanban" && (
        <StrategyKanbanBoard
          onMapPath={goToPathFinder}
          selectedBoardId={selectedBoardId}
          setSelectedBoardId={setSelectedBoardId}
          showNewBoard={showNewBoard}
          setShowNewBoard={setShowNewBoard}
        />
      )}
      {activeView === "bill-influence" && <BillInfluenceView prefill={billPrefill} onMapPath={goToPathFinder} />}
      {staffDirectoryAvailable && activeView === "pathfinder" && (
        <NetworkPathFinder prefill={pathfinderPrefill} onLookUpBill={goToBill} onOpenPipeline={() => setActiveView("kanban")} />
      )}
      {staffDirectoryAvailable && activeView === "power-grid" && <PowerGridDashboard onMapPath={goToPathFinder} />}
    </StrategyFrame>
  );
}
