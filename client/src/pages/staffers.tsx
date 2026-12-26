import { OfficialOffices } from "@/components/official-offices";
import { staffDirectoryAvailable, staffNotice } from "@shared/source-policy";
import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getAvatarUrl } from "@/lib/avatar-utils";
import { MemberPhoto, useMemberPhotos } from "@/lib/member-photos";
import { useLocation, useSearch } from "wouter";
import {
  Plus,
  Search,
  Building2,
  Briefcase,
  MapPin,
  Mail,
  RefreshCw,
  User,
  ExternalLink,
  Database,
  Phone,
  ChevronLeft,
  ChevronRight,
  History,
  FileText,
  Linkedin,
  MoreHorizontal,
  UserPlus,
  FolderOpen,
  Copy,
  Book,
  Building,
  Shield,
  Loader2,
  Landmark,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import type { Staffer, LegistormStaffer } from "@shared/schema";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import type { ReactNode } from "react";

const LS_PAGE = 48;
const VET_PAGE = 48;

const CHAMBERS = [
  { value: "all", label: "All Chambers" },
  { value: "House", label: "House" },
  { value: "Senate", label: "Senate" },
  { value: "Both", label: "Both" },
  { value: "Former", label: "Former" },
];

const PARTIES = [
  { value: "all", label: "All Parties" },
  { value: "Republican", label: "Republican" },
  { value: "Democrat", label: "Democrat" },
  { value: "Independent", label: "Independent" },
];

const SPECIALTIES = [
  "Communications",
  "Policy",
  "Legal",
  "Operations",
  "Legislative Affairs",
  "Scheduling",
  "Press",
  "Outreach",
];

const US_STATES = [
  { value: "all", label: "All States" },
  { value: "AL", label: "Alabama" },
  { value: "AK", label: "Alaska" },
  { value: "AZ", label: "Arizona" },
  { value: "AR", label: "Arkansas" },
  { value: "CA", label: "California" },
  { value: "CO", label: "Colorado" },
  { value: "CT", label: "Connecticut" },
  { value: "DE", label: "Delaware" },
  { value: "FL", label: "Florida" },
  { value: "GA", label: "Georgia" },
  { value: "HI", label: "Hawaii" },
  { value: "ID", label: "Idaho" },
  { value: "IL", label: "Illinois" },
  { value: "IN", label: "Indiana" },
  { value: "IA", label: "Iowa" },
  { value: "KS", label: "Kansas" },
  { value: "KY", label: "Kentucky" },
  { value: "LA", label: "Louisiana" },
  { value: "ME", label: "Maine" },
  { value: "MD", label: "Maryland" },
  { value: "MA", label: "Massachusetts" },
  { value: "MI", label: "Michigan" },
  { value: "MN", label: "Minnesota" },
  { value: "MS", label: "Mississippi" },
  { value: "MO", label: "Missouri" },
  { value: "MT", label: "Montana" },
  { value: "NE", label: "Nebraska" },
  { value: "NV", label: "Nevada" },
  { value: "NH", label: "New Hampshire" },
  { value: "NJ", label: "New Jersey" },
  { value: "NM", label: "New Mexico" },
  { value: "NY", label: "New York" },
  { value: "NC", label: "North Carolina" },
  { value: "ND", label: "North Dakota" },
  { value: "OH", label: "Ohio" },
  { value: "OK", label: "Oklahoma" },
  { value: "OR", label: "Oregon" },
  { value: "PA", label: "Pennsylvania" },
  { value: "RI", label: "Rhode Island" },
  { value: "SC", label: "South Carolina" },
  { value: "SD", label: "South Dakota" },
  { value: "TN", label: "Tennessee" },
  { value: "TX", label: "Texas" },
  { value: "UT", label: "Utah" },
  { value: "VT", label: "Vermont" },
  { value: "VA", label: "Virginia" },
  { value: "WA", label: "Washington" },
  { value: "WV", label: "West Virginia" },
  { value: "WI", label: "Wisconsin" },
  { value: "WY", label: "Wyoming" },
];

function getPartyColor(party: string | null): string {
  switch (party) {
    case "Republican": return "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/20";
    case "Democrat": return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20";
    case "Independent": return "bg-muted text-foreground/80 border-border";
    default: return "bg-muted text-muted-foreground";
  }
}

// Chambers are neutral labels, not categories that need their own colors.
function getChamberColor(chamber: string | null): string {
  switch (chamber) {
    case "Former": return "bg-muted text-muted-foreground border-transparent";
    default: return "bg-transparent text-foreground/80 border-border";
  }
}

interface VeteranStaffer {
  id: string;
  fullName: string;
  currentTitle: string | null;
  currentOffice: string | null;
  currentMemberName: string | null;
  chamber: string | null;
  state: string | null;
  email: string | null;
  phone: string | null;
  careerResearch: string | null;
  linkedinUrl: string | null;
  photoUrl?: string | null;
}

function detectMilitaryBranch(title: string | null, research: string | null): string | null {
  const text = ((title || "") + " " + (research || "")).toLowerCase();
  if (/\b(marine corps|marines|usmc)\b/.test(text)) return "Marines";
  if (/\b(air force|usaf)\b/.test(text)) return "Air Force";
  if (/\b(space force|ussf)\b/.test(text)) return "Space Force";
  if (/\b(coast guard|uscg)\b/.test(text)) return "Coast Guard";
  if (/\b(national guard)\b/.test(text)) return "National Guard";
  if (/\b(navy|usn|naval)\b/.test(text)) return "Navy";
  if (/\b(army|usa soldier)\b/.test(text)) return "Army";
  if (/\bveteran\b/.test(text) && /\baffairs\b/.test(text)) return null;
  return null;
}

function getInitials(name: string): string {
  const parts = name.split(" ").filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return (parts[0]?.[0] || "?").toUpperCase();
}

function renderMarkdownBlock(content: string) {
  const normalized = content.replace(/\\n/g, "\n");
  const renderInline = (text: string) => {
    const parts = text.replace(/\[\d+\]/g, "").split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={i} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>;
      }
      return <span key={i}>{part}</span>;
    });
  };
  return normalized.split(/\n{2,}/).map((block, bIdx) => {
    const trimmed = block.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith("### ")) return <h4 key={bIdx} className="font-semibold text-sm mt-2 first:mt-0 text-foreground">{renderInline(trimmed.replace(/^###\s*/, ""))}</h4>;
    if (trimmed.startsWith("## ")) return <h3 key={bIdx} className="font-semibold text-base mt-3 first:mt-0 text-foreground">{renderInline(trimmed.replace(/^##\s*/, ""))}</h3>;
    if (trimmed.startsWith("# ")) return <h2 key={bIdx} className="font-bold text-base mt-3 first:mt-0 text-foreground">{renderInline(trimmed.replace(/^#\s*/, ""))}</h2>;
    const lines = trimmed.split("\n");
    return (
      <div key={bIdx} className="space-y-1">
        {lines.map((line, lIdx) => {
          const l = line.trim();
          if (!l) return null;
          if (l.startsWith("### ")) return <h4 key={lIdx} className="font-semibold text-sm mt-2 text-foreground">{renderInline(l.replace(/^###\s*/, ""))}</h4>;
          if (l.startsWith("## ")) return <h3 key={lIdx} className="font-semibold text-base mt-2 text-foreground">{renderInline(l.replace(/^##\s*/, ""))}</h3>;
          if (/^\s*[-*]\s/.test(l)) {
            return (
              <div key={lIdx} className="flex gap-2 text-muted-foreground leading-relaxed pl-1">
                <span className="text-muted-foreground/60 mt-0.5 shrink-0">-</span>
                <span>{renderInline(l.replace(/^\s*[-*]\s*/, ""))}</span>
              </div>
            );
          }
          return <p key={lIdx} className="text-muted-foreground leading-relaxed">{renderInline(l)}</p>;
        })}
      </div>
    );
  });
}

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i} className="font-medium text-foreground">{part.slice(2, -2)}</strong>;
    }
    return <span key={i}>{part}</span>;
  });
}

// One card for every staffer list on the page (directory, veterans, your
// firm's own): navy initials tile, name with the chamber on the right, title,
// the office they work for, party/state chips and a mailto footer.
function StafferCard({
  name,
  title,
  member,
  office,
  chamber,
  party,
  state,
  email,
  extra,
  onOpen,
  testId,
}: {
  name: string;
  title?: string | null;
  member?: string | null;
  office?: string | null;
  chamber?: string | null;
  party?: string | null;
  state?: string | null;
  email?: string | null;
  extra?: ReactNode;
  onOpen: () => void;
  testId?: string;
}) {
  const where = member ? `Office of ${member}` : office;
  const memberPhotos = useMemberPhotos();
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className="group flex h-full cursor-pointer flex-col rounded-xl border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      data-testid={testId}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#14253D] text-sm font-bold text-white shadow-sm dark:bg-white/10"
        >
          {getInitials(name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate text-[15px] font-semibold leading-tight text-foreground group-hover:text-primary">{name}</h3>
            {chamber && (
              <span className="shrink-0 pt-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {chamber}
              </span>
            )}
          </div>
          <p className="mt-0.5 line-clamp-2 text-sm text-foreground/80">{title || "Staff"}</p>
        </div>
      </div>
      {where && (
        <p className="mt-3 flex min-w-0 items-center gap-2.5 text-sm text-muted-foreground">
          <MemberPhoto url={member ? memberPhotos[member] : null} name={member} className="h-9 w-9" iconClassName="h-4 w-4" />
          <span className="truncate">{where}</span>
        </p>
      )}
      {(party || state || extra) && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {party && (
            <Badge variant="outline" className={getPartyColor(party)}>
              {party}
            </Badge>
          )}
          {state && <Badge variant="outline">{state}</Badge>}
          {extra}
        </div>
      )}
      {email && (
        <div className="mt-auto pt-3">
          <a
            href={`mailto:${email}`}
            onClick={(e) => e.stopPropagation()}
            className="flex min-w-0 items-center gap-1.5 border-t pt-3 text-xs text-muted-foreground hover:text-primary"
          >
            <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">{email}</span>
          </a>
        </div>
      )}
    </div>
  );
}

function StafferGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading staffers">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3.5 w-1/2" />
            </div>
          </div>
          <Skeleton className="mt-4 h-3.5 w-3/4" />
          <div className="mt-3 flex gap-1.5">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-10" />
          </div>
        </div>
      ))}
    </div>
  );
}

function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-10 text-center shadow-sm" role="alert">
      <p className="text-base font-semibold text-foreground">We couldn't load {what}</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">This is usually a brief hiccup on our side. Try again in a moment.</p>
      <Button variant="outline" className="mt-4" onClick={onRetry}>
        <RefreshCw className="mr-2 h-4 w-4" />
        Try again
      </Button>
    </div>
  );
}

const BAND_TAB =
  "rounded-md px-3 py-1 text-white/75 hover:text-white data-[state=active]:bg-white data-[state=active]:text-[#14253D] data-[state=active]:shadow-sm";

type DirectoryStatus = {
  syncHistory: any[];
  totalStaffers: number;
  currentStaffers: number;
  breakdown?: { house: number; senate: number; withEmail: number; offices: number; veterans: number };
  isConfigured: boolean;
};

export default function StaffersPage() {
  const memberPhotos = useMemberPhotos();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [activeTab, setActiveTab] = useState<string>("official");
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [selectedStaffers, setSelectedStaffers] = useState<string[]>([]);
  const [selectMode, setSelectMode] = useState(false);
  const [exportingMiro, setExportingMiro] = useState(false);
  
  const [searchQuery, setSearchQuery] = useState("");
  const [memberFilter, setMemberFilter] = useState("");
  const [chamberFilter, setChamberFilter] = useState("all");
  const [partyFilter, setPartyFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState("all");
  const [specialtyFilter, setSpecialtyFilter] = useState("");

  const [lsQueryInput, setLsQueryInput] = useState("");
  const [lsQuery, setLsQuery] = useState("");
  const [lsChamber, setLsChamber] = useState("all");
  const [lsParty, setLsParty] = useState("all");
  const [lsState, setLsState] = useState("all");
  const [lsPage, setLsPage] = useState(0);
  const [lsSelectedId, setLsSelectedId] = useState<number | null>(null);
  const [lsResearchResult, setLsResearchResult] = useState<string | null>(null);

  // Global search links here as /staffers?staffer=<legistormId>: open that
  // staffer's profile, then drop the param.
  const urlSearch = useSearch();
  // /staffers?q=<text> (e.g. Strategy Board → Power Grid → All staff) opens
  // the directory already searched.
  useEffect(() => {
    if (!staffDirectoryAvailable) return;
    const params = new URLSearchParams(urlSearch);
    const id = Number(params.get("staffer"));
    const q = params.get("q")?.trim();
    // /staffers?state=TX (State map → Hill staff) opens the directory filtered to that state.
    const st = params.get("state")?.trim().toUpperCase();
    if (st && /^[A-Z]{2}$/.test(st) && !q && !(Number.isInteger(id) && id > 0)) {
      setActiveTab("legistorm");
      setLsState(st);
      setLsPage(0);
      window.history.replaceState(null, "", window.location.pathname);
      return;
    }
    if (Number.isInteger(id) && id > 0) {
      setActiveTab("legistorm");
      setLsSelectedId(id);
      window.history.replaceState(null, "", window.location.pathname);
    } else if (q) {
      setActiveTab("legistorm");
      setLsQueryInput(q);
      setLsQuery(q);
      setLsPage(0);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [urlSearch]);
  // Search as you type, without a request per keystroke.
  useEffect(() => {
    const next = lsQueryInput.trim();
    if (next === lsQuery) return;
    const t = setTimeout(() => {
      setLsQuery(next);
      setLsPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [lsQueryInput, lsQuery]);
  const [linkedinLookupLoading, setLinkedinLookupLoading] = useState(false);

  const [vetStafferSearch, setVetStafferSearch] = useState("");
  const [vetVisible, setVetVisible] = useState(VET_PAGE);
  const [selectedVetStaffer, setSelectedVetStaffer] = useState<VeteranStaffer | null>(null);
  const [vetStafferResearchResult, setVetStafferResearchResult] = useState<string | null>(null);
  
  const [newStaffer, setNewStaffer] = useState({
    name: "",
    currentPosition: "",
    currentOrganization: "",
    currentMember: "",
    chamber: "",
    party: "",
    state: "",
    specialty: "",
    bio: "",
    contactEmail: "",
    linkedinUrl: "",
  });

  const searchParams = new URLSearchParams();
  if (searchQuery) searchParams.set("q", searchQuery);
  if (memberFilter) searchParams.set("member", memberFilter);
  if (chamberFilter !== "all") searchParams.set("chamber", chamberFilter);
  if (partyFilter !== "all") searchParams.set("party", partyFilter);
  if (stateFilter !== "all") searchParams.set("state", stateFilter);
  if (specialtyFilter) searchParams.set("specialty", specialtyFilter);

  const {
    data: searchResult,
    error: myError,
    refetch: refetchMine,
    isFetching: myFetching,
    isPlaceholderData: myPlaceholder,
  } = useQuery<{ staffers: Staffer[]; total: number }>({
    queryKey: ["/api/staffers/search", searchParams.toString()],
    queryFn: async () => {
      const res = await fetch(`/api/staffers/search?${searchParams.toString()}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error(`${res.status}: Failed to search staffers`);
      return res.json();
    },
    enabled: activeTab === "mine",
    placeholderData: (prev) => prev,
  });
  const myPending = myPlaceholder && myFetching;

  const { data: stats, error: statsError, refetch: refetchStats } = useQuery<{
    totalStaffers: number;
    byChamber: Record<string, number>;
    byParty: Record<string, number>;
    topOrganizations: { name: string; count: number }[];
  }>({
    queryKey: ["/api/staffers/stats"],
  });

  const lsSearchParams = new URLSearchParams();
  if (lsQuery) lsSearchParams.set("q", lsQuery);
  if (lsChamber !== "all") lsSearchParams.set("chamber", lsChamber);
  if (lsParty !== "all") lsSearchParams.set("party", lsParty);
  if (lsState !== "all") lsSearchParams.set("state", lsState);
  lsSearchParams.set("limit", String(LS_PAGE));
  lsSearchParams.set("offset", (lsPage * LS_PAGE).toString());

  const lsSearchUrl = `/api/legistorm/staffers?${lsSearchParams.toString()}`;

  const {
    data: lsResult,
    error: lsError,
    refetch: refetchLs,
    isFetching: lsFetching,
    isPlaceholderData: lsPlaceholder,
  } = useQuery<{
    staffers: LegistormStaffer[];
    total: number;
    limit: number;
    offset: number;
  }>({
    queryKey: ["/api/legistorm/staffers", lsQuery, lsChamber, lsParty, lsState, lsPage],
    queryFn: async () => {
      const res = await fetch(lsSearchUrl, { credentials: "include" });
      if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
      return res.json();
    },
    enabled: activeTab === "legistorm",
    staleTime: 30000,
    placeholderData: (prev) => prev,
  });
  const lsPending = lsPlaceholder && lsFetching;
  const lsFiltered = !!lsQuery || !!lsQueryInput.trim() || lsChamber !== "all" || lsParty !== "all" || lsState !== "all";
  const clearLsFilters = () => {
    setLsQueryInput("");
    setLsQuery("");
    setLsChamber("all");
    setLsParty("all");
    setLsState("all");
    setLsPage(0);
  };
  const clearMyFilters = () => {
    setSearchQuery("");
    setMemberFilter("");
    setChamberFilter("all");
    setPartyFilter("all");
    setStateFilter("all");
    setSpecialtyFilter("");
  };

  const { data: lsStatus } = useQuery<DirectoryStatus>({
    queryKey: ["/api/legistorm/status"], enabled: staffDirectoryAvailable,
    refetchInterval: (query) => {
      const data = query.state.data;
      const isRunning = data?.syncHistory?.some((s: any) => s.status === "running");
      return isRunning ? 3000 : false;
    },
  });

  const { data: lsStafferDetail } = useQuery<LegistormStaffer>({
    queryKey: [`/api/legistorm/staffers/${lsSelectedId}`],
    enabled: !!lsSelectedId,
  });

  const { data: veteranStaffers, error: vetError, refetch: refetchVets } = useQuery<VeteranStaffer[]>({
    queryKey: ["/api/veterans/staffers"],
    enabled: activeTab === "veterans",
  });

  const filteredVetStaffers = (veteranStaffers || []).filter(s => {
    if (!vetStafferSearch.trim()) return true;
    const q = vetStafferSearch.toLowerCase();
    return s.fullName.toLowerCase().includes(q) ||
      (s.currentTitle && s.currentTitle.toLowerCase().includes(q)) ||
      (s.currentMemberName && s.currentMemberName.toLowerCase().includes(q)) ||
      (s.state && s.state.toLowerCase().includes(q));
  });

  const vetStafferResearchMutation = useMutation({
    mutationFn: async (staffer: VeteranStaffer) => {
      const res = await apiRequest("POST", "/api/research/staffer", {
        name: staffer.fullName,
        title: staffer.currentTitle,
        organization: staffer.currentOffice,
        memberName: staffer.currentMemberName,
      });
      return await res.json();
    },
    onSuccess: (data: any) => {
      let content = data?.data?.rawContent || data?.data?.content || data?.data?.bio || data?.content || data?.summary || "";
      if (!content && data?.data && typeof data.data === "object") {
        const vals = Object.values(data.data).filter((v: any) => typeof v === "string" && v.length > 20);
        if (vals.length > 0) content = vals.join("\n\n");
      }
      if (content && typeof content === "string") {
        try {
          const parsed = JSON.parse(content);
          content = parsed?.rawContent || parsed?.content || parsed?.bio || Object.values(parsed).filter((v: any) => typeof v === "string" && v.length > 20).join("\n\n") || content;
        } catch {}
      }
      setVetStafferResearchResult(content || (typeof data === "string" ? data : "No research content available."));
    },
    onError: (error: Error) => {
      toast({ title: "Research failed", description: error.message, variant: "destructive" });
    },
  });

  useEffect(() => {
    if (lsStafferDetail?.careerResearch) {
      setLsResearchResult(lsStafferDetail.careerResearch);
    } else {
      setLsResearchResult(null);
    }
  }, [lsStafferDetail, lsSelectedId]);

  const syncMutation = useMutation({
    mutationFn: async (type: "full" | "incremental") => {
      return apiRequest("POST", `/api/legistorm/sync/${type}`);
    },
    onSuccess: () => {
      toast({ title: "Sync started", description: "LegiStorm sync is running in the background." });
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === "string" && key.startsWith("/api/legistorm");
        },
      });
    },
    onError: (error: Error) => {
      toast({ title: "Sync failed", description: error.message, variant: "destructive" });
    },
  });

  const lsResearchMutation = useMutation({
    mutationFn: async (staffer: LegistormStaffer) => {
      const res = await apiRequest("POST", "/api/research/staffer", {
        name: staffer.fullName,
        title: staffer.currentTitle,
        organization: staffer.currentOffice,
        memberName: staffer.currentMemberName,
        legistormId: staffer.legistormId,
      });
      return await res.json();
    },
    onSuccess: (data: any) => {
      let content = data?.content || data?.summary || "";
      if (content && typeof content === "string") {
        try {
          const parsed = JSON.parse(content);
          content = parsed?.rawContent || parsed?.content || parsed?.bio || Object.values(parsed).filter((v: any) => typeof v === "string" && v.length > 20).join("\n\n") || content;
        } catch {}
      }
      setLsResearchResult(content || "No research content available.");
      const foundLinkedin = data?.data?.linkedinUrl;
      if (foundLinkedin) {
        toast({ title: "Research Complete", description: `Career research done and LinkedIn profile found.` });
        queryClient.invalidateQueries({ queryKey: [`/api/legistorm/staffers/${lsSelectedId}`] });
      }
    },
    onError: (error: Error) => {
      toast({ title: "Research failed", description: error.message, variant: "destructive" });
    },
  });

  const { data: lsStafferBills } = useQuery<any[]>({
    queryKey: ["/api/legistorm/staffers", lsSelectedId, "bills"],
    queryFn: async () => {
      const res = await fetch(`/api/legistorm/staffers/${lsSelectedId}/bills`, { credentials: "include" });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!lsSelectedId,
  });

  const linkedinLookupMutation = useMutation({
    mutationFn: async (legistormId: number) => {
      setLinkedinLookupLoading(true);
      const res = await apiRequest("POST", `/api/legistorm/staffers/${legistormId}/linkedin`);
      return await res.json();
    },
    onSuccess: (data: any) => {
      if (data.success && data.linkedinUrl) {
        toast({ title: "LinkedIn Found", description: "Profile URL saved to staffer record." });
        queryClient.invalidateQueries({ queryKey: [`/api/legistorm/staffers/${lsSelectedId}`] });
      } else {
        toast({ title: "Not Found", description: data.error || "Could not find a LinkedIn profile for this staffer.", variant: "destructive" });
      }
      setLinkedinLookupLoading(false);
    },
    onError: (error: Error) => {
      toast({ title: "Lookup failed", description: error.message, variant: "destructive" });
      setLinkedinLookupLoading(false);
    },
  });

  const createStafferMutation = useMutation({
    mutationFn: async (data: typeof newStaffer) => {
      return apiRequest("POST", "/api/staffers", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === "string" && key.startsWith("/api/staffers");
        },
      });
      toast({ title: "Staffer added", description: "You'll find it under Added by your firm." });
      setAddDialogOpen(false);
      setActiveTab("mine");
      setNewStaffer({
        name: "",
        currentPosition: "",
        currentOrganization: "",
        currentMember: "",
        chamber: "",
        party: "",
        state: "",
        specialty: "",
        bio: "",
        contactEmail: "",
        linkedinUrl: "",
      });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to add staffer", description: error.message, variant: "destructive" });
    },
  });

  const staffers = searchResult?.staffers || [];

  // The sync controls are for platform admins only, and hidden while an admin
  // is viewing the app as a firm so they see exactly what the firm sees.
  const { data: userRole } = useQuery<{ isSuperAdmin?: boolean; impersonatingClientId?: string }>({
    queryKey: ["/api/user/role"],
  });
  const isAdmin = !!userRole?.isSuperAdmin && !userRole?.impersonatingClientId;
  const latestSync = lsStatus?.syncHistory?.[0];
  const syncBusy = syncMutation.isPending || latestSync?.status === "running";
  const lastGoodSync = lsStatus?.syncHistory?.find((s: any) => s.status === "completed" && s.completedAt);
  const lastSyncText = latestSync?.status === "running"
    ? `Sync in progress · ${(latestSync.recordsProcessed || 0).toLocaleString()} records so far`
    : lastGoodSync
      ? `Last updated ${new Date(lastGoodSync.completedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}${latestSync?.status === "failed" ? " · latest sync failed" : ""}`
      : "Not synced yet";

  const current = lsStatus?.currentStaffers ?? 0;
  const b = lsStatus?.breakdown;
  const headerStats = lsStatus
    ? ([
        { label: `${current.toLocaleString()} current staffers`, tone: "primary", testId: "stat-current" },
        b?.house ? { label: `${b.house.toLocaleString()} House`, testId: "stat-house" } : null,
        b?.senate ? { label: `${b.senate.toLocaleString()} Senate`, testId: "stat-senate" } : null,
        b?.offices ? { label: `${b.offices.toLocaleString()} offices`, testId: "stat-offices" } : null,
        b && current > 0 && b.withEmail > 0
          ? { label: `${Math.round((b.withEmail / current) * 100)}% with email`, testId: "stat-email" }
          : null,
      ] as (HeaderStat | null)[]).filter((x): x is HeaderStat => x !== null)
    : undefined;

  const lsTotal = lsResult?.total ?? 0;
  const lsPages = Math.max(1, Math.ceil(lsTotal / LS_PAGE));
  const lsPager = lsTotal > 0 ? (
    <div className="flex items-center gap-2">
      <span className="text-sm tabular-nums text-muted-foreground">
        {(lsPage * LS_PAGE + 1).toLocaleString()}–{Math.min((lsPage + 1) * LS_PAGE, lsTotal).toLocaleString()} of {lsTotal.toLocaleString()}
      </span>
      <Button
        variant="outline"
        size="icon"
        onClick={() => setLsPage((p) => Math.max(0, p - 1))}
        disabled={lsPage === 0}
        aria-label="Previous page"
        data-testid="button-ls-prev"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <Button
        variant="outline"
        size="icon"
        onClick={() => setLsPage((p) => Math.min(lsPages - 1, p + 1))}
        disabled={lsPage + 1 >= lsPages}
        aria-label="Next page"
        data-testid="button-ls-next"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  ) : null;

  const toggleSelectStaffer = (id: string) => {
    setSelectedStaffers((prev) =>
      prev.includes(id) ? prev.filter((sid) => sid !== id) : [...prev, id]
    );
  };

  const selectAllStaffers = () => {
    if (selectedStaffers.length === staffers.length) {
      setSelectedStaffers([]);
    } else {
      setSelectedStaffers(staffers.map((s) => s.id));
    }
  };

  const handleMapSelectedToMiro = async () => {
    if (selectedStaffers.length === 0) return;
    setExportingMiro(true);
    try {
      const res = await apiRequest("POST", "/api/miro/map-multiple", {
        stafferIds: selectedStaffers,
        boardName: `Selected Staffers (${selectedStaffers.length})`,
      });
      const data = await res.json();
      toast({ title: "Miro board created", description: `Created board with ${data.itemsCreated} items` });
      window.open(data.miroBoardUrl, "_blank");
      setSelectedStaffers([]);
      setSelectMode(false);
    } catch (error) {
      toast({
        title: "Failed to create Miro board",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setExportingMiro(false);
    }
  };

  const handleMapOfficeToMiro = async () => {
    if (!memberFilter) return;
    setExportingMiro(true);
    try {
      const res = await apiRequest("POST", "/api/miro/map-office", { memberName: memberFilter });
      const data = await res.json();
      toast({ title: "Miro board created", description: `Created board with ${data.itemsCreated} items for ${memberFilter}` });
      window.open(data.miroBoardUrl, "_blank");
    } catch (error) {
      toast({
        title: "Failed to create Miro board",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setExportingMiro(false);
    }
  };

  return (
    <PageShell className="space-y-6">
      <PageHeader
        variant="band"
        icon="people"
        eyebrow="Reach"
        title="Staff Directory"
        description={staffDirectoryAvailable ? "Browse offices and records." : staffNotice}
        className="mb-0"
        stats={headerStats}
        actions={
          <>
            {isAdmin && staffDirectoryAvailable && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="Directory data (admin)" data-testid="button-directory-admin">
                    {syncBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72">
                  <div className="px-2 py-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Admin · directory data</p>
                    <p className="mt-1 text-sm text-foreground" data-testid="text-last-sync">{lastSyncText}</p>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => syncMutation.mutate("incremental")}
                    disabled={syncBusy}
                    data-testid="button-incremental-sync"
                  >
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Incremental sync
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => syncMutation.mutate("full")}
                    disabled={syncBusy}
                    data-testid="button-full-sync"
                  >
                    <Database className="mr-2 h-4 w-4" />
                    Full sync
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
              <DialogTrigger asChild>
                <Button data-testid="button-add-staffer">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Staffer
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Add New Staffer</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="name">Name *</Label>
                      <Input
                        id="name"
                        data-testid="input-staffer-name"
                        value={newStaffer.name}
                        onChange={(e) => setNewStaffer({ ...newStaffer, name: e.target.value })}
                        placeholder="Full name"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="position">Current Position</Label>
                      <Input
                        id="position"
                        data-testid="input-staffer-position"
                        value={newStaffer.currentPosition}
                        onChange={(e) => setNewStaffer({ ...newStaffer, currentPosition: e.target.value })}
                        placeholder="e.g., Chief of Staff"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="organization">Current Organization</Label>
                      <Input
                        id="organization"
                        data-testid="input-staffer-organization"
                        value={newStaffer.currentOrganization}
                        onChange={(e) => setNewStaffer({ ...newStaffer, currentOrganization: e.target.value })}
                        placeholder="e.g., Office of the Speaker"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="member">Current Member</Label>
                      <Input
                        id="member"
                        data-testid="input-staffer-member"
                        value={newStaffer.currentMember}
                        onChange={(e) => setNewStaffer({ ...newStaffer, currentMember: e.target.value })}
                        placeholder="e.g., Mike Johnson"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label>Chamber</Label>
                      <Select
                        value={newStaffer.chamber}
                        onValueChange={(v) => setNewStaffer({ ...newStaffer, chamber: v })}
                      >
                        <SelectTrigger data-testid="select-staffer-chamber">
                          <SelectValue placeholder="Select chamber" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="House">House</SelectItem>
                          <SelectItem value="Senate">Senate</SelectItem>
                          <SelectItem value="Both">Both</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Party</Label>
                      <Select
                        value={newStaffer.party}
                        onValueChange={(v) => setNewStaffer({ ...newStaffer, party: v })}
                      >
                        <SelectTrigger data-testid="select-staffer-party">
                          <SelectValue placeholder="Select party" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Republican">Republican</SelectItem>
                          <SelectItem value="Democrat">Democrat</SelectItem>
                          <SelectItem value="Independent">Independent</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>State</Label>
                      <Select
                        value={newStaffer.state}
                        onValueChange={(v) => setNewStaffer({ ...newStaffer, state: v })}
                      >
                        <SelectTrigger data-testid="select-staffer-state">
                          <SelectValue placeholder="Select state" />
                        </SelectTrigger>
                        <SelectContent>
                          {US_STATES.filter(s => s.value !== "all").map((state) => (
                            <SelectItem key={state.value} value={state.value}>
                              {state.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="specialty">Specialty</Label>
                    <Select
                      value={newStaffer.specialty}
                      onValueChange={(v) => setNewStaffer({ ...newStaffer, specialty: v })}
                    >
                      <SelectTrigger data-testid="select-staffer-specialty">
                        <SelectValue placeholder="Select specialty" />
                      </SelectTrigger>
                      <SelectContent>
                        {SPECIALTIES.map((specialty) => (
                          <SelectItem key={specialty} value={specialty}>
                            {specialty}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="email">Contact Email</Label>
                      <Input
                        id="email"
                        type="email"
                        data-testid="input-staffer-email"
                        value={newStaffer.contactEmail}
                        onChange={(e) => setNewStaffer({ ...newStaffer, contactEmail: e.target.value })}
                        placeholder="email@example.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="linkedin">LinkedIn URL</Label>
                      <Input
                        id="linkedin"
                        data-testid="input-staffer-linkedin"
                        value={newStaffer.linkedinUrl}
                        onChange={(e) => setNewStaffer({ ...newStaffer, linkedinUrl: e.target.value })}
                        placeholder="https://linkedin.com/in/..."
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="bio">Bio</Label>
                    <Textarea
                      id="bio"
                      data-testid="input-staffer-bio"
                      value={newStaffer.bio}
                      onChange={(e) => setNewStaffer({ ...newStaffer, bio: e.target.value })}
                      placeholder="Brief biography..."
                      rows={3}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setAddDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    onClick={() => createStafferMutation.mutate(newStaffer)}
                    disabled={!newStaffer.name || createStafferMutation.isPending}
                    data-testid="button-submit-staffer"
                  >
                    {createStafferMutation.isPending ? "Adding..." : "Add Staffer"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        }
      >
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="h-auto max-w-full flex-wrap justify-start bg-white/10 p-1" aria-label="Staff lists">
            <TabsTrigger value="official" className={BAND_TAB}>Official channels</TabsTrigger>
            <TabsTrigger disabled={!staffDirectoryAvailable} value="legistorm" className={BAND_TAB} data-testid="tab-legistorm">
              LegiStorm
              {lsStatus && <span className="ml-1.5 tabular-nums opacity-70">{lsStatus.currentStaffers.toLocaleString()}</span>}
            </TabsTrigger>
            <TabsTrigger disabled={!staffDirectoryAvailable} value="veterans" className={BAND_TAB} data-testid="tab-veterans">
              Veterans &amp; military
              {lsStatus?.breakdown && <span className="ml-1.5 tabular-nums opacity-70">{lsStatus.breakdown.veterans.toLocaleString()}</span>}
            </TabsTrigger>
            <TabsTrigger value="mine" className={BAND_TAB} data-testid="tab-mine">
              Added by your firm
              {stats && <span className="ml-1.5 tabular-nums opacity-70">{stats.totalStaffers.toLocaleString()}</span>}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </PageHeader>

      {activeTab === "official" && <OfficialOffices staff />}
      {activeTab === "legistorm" && (
        <section className="space-y-4" aria-label="Congressional staff directory">
          <div className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-3 shadow-sm sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name, title or office…"
                value={lsQueryInput}
                onChange={(e) => setLsQueryInput(e.target.value)}
                className="w-full pl-9"
                aria-label="Search the staff directory"
                data-testid="input-ls-search"
              />
            </div>
            <Select value={lsChamber} onValueChange={(v) => { setLsChamber(v); setLsPage(0); }}>
              <SelectTrigger data-testid="select-ls-chamber" aria-label="Chamber">
                <SelectValue placeholder="Chamber" />
              </SelectTrigger>
              <SelectContent>
                {CHAMBERS.filter(c => c.value !== "Both" && c.value !== "Former").map((c) => (
                  <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={lsParty} onValueChange={(v) => { setLsParty(v); setLsPage(0); }}>
              <SelectTrigger data-testid="select-ls-party" aria-label="Party">
                <SelectValue placeholder="Party" />
              </SelectTrigger>
              <SelectContent>
                {PARTIES.map((p) => (
                  <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={lsState} onValueChange={(v) => { setLsState(v); setLsPage(0); }}>
              <SelectTrigger data-testid="select-ls-state" aria-label="State">
                <SelectValue placeholder="State" />
              </SelectTrigger>
              <SelectContent>
                {US_STATES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {lsFiltered && (
              <Button variant="ghost" onClick={clearLsFilters} data-testid="button-ls-clear">
                Clear
              </Button>
            )}
          </div>

          {lsError && !lsResult ? (
            <LoadError what="the staff directory" onRetry={() => refetchLs()} />
          ) : !lsResult ? (
            <StafferGridSkeleton count={9} />
          ) : lsResult.staffers.length === 0 && !lsPending ? (
            (lsStatus?.totalStaffers ?? 1) === 0 && !lsFiltered ? (
              <EmptyState
                icon="people"
                title="The staff directory is on its way"
                description={
                  isAdmin
                    ? "Run a full sync to load congressional staff from LegiStorm."
                    : "We're loading the congressional staff directory. Check back shortly."
                }
                action={
                  isAdmin ? (
                    <Button onClick={() => syncMutation.mutate("full")} disabled={syncBusy}>
                      <Database className="mr-2 h-4 w-4" />
                      Start full sync
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="rounded-xl border bg-card px-6 py-10 text-center shadow-sm" data-testid="ls-no-match">
                <p className="text-base font-semibold text-foreground">No staffers match</p>
                <p className="mt-1 text-sm text-muted-foreground">Try a shorter name, or widen the chamber, party or state.</p>
                <Button variant="outline" className="mt-4" onClick={clearLsFilters}>
                  Clear filters
                </Button>
              </div>
            )
          ) : (
            <>
              <SectionHeader
                className="mb-0"
                title={lsFiltered ? "Matching staffers" : "Congressional staff"}
                count={lsResult.total}
                description="Open anyone for their career, contact details and the bills their office is working on."
                actions={lsPager}
              />
              <div
                className={`grid grid-cols-1 gap-4 transition-opacity md:grid-cols-2 xl:grid-cols-3 ${lsPending ? "opacity-60" : ""}`}
                aria-busy={lsPending}
              >
                {lsResult.staffers.map((staffer) => (
                  <StafferCard
                    key={staffer.id}
                    name={staffer.fullName}
                    title={staffer.currentTitle}
                    member={staffer.currentMemberName}
                    office={staffer.currentOffice}
                    chamber={staffer.chamber}
                    party={staffer.party}
                    state={staffer.state}
                    email={staffer.email}
                    onOpen={() => setLsSelectedId(staffer.legistormId)}
                    testId={`card-ls-staffer-${staffer.legistormId}`}
                  />
                ))}
              </div>
              {lsResult.total > LS_PAGE && <div className="flex justify-end">{lsPager}</div>}
            </>
          )}
          <p className="text-center text-xs text-muted-foreground">Staff data from LegiStorm.</p>
        </section>
      )}

      {activeTab === "veterans" && (
        <section className="space-y-4" aria-label="Veteran staffers and military liaisons">
          <SectionHeader
            className="mb-0"
            title="Veterans & military liaisons"
            count={veteranStaffers ? filteredVetStaffers.length : null}
            description="Staffers whose title or career points to military or veterans work."
            actions={
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search name, title, office…"
                  value={vetStafferSearch}
                  onChange={(e) => { setVetStafferSearch(e.target.value); setVetVisible(VET_PAGE); }}
                  className="pl-9"
                  aria-label="Search veteran staffers"
                  data-testid="input-search-vet-staffers"
                />
              </div>
            }
          />
          {vetError && !veteranStaffers ? (
            <LoadError what="veteran staffers" onRetry={() => refetchVets()} />
          ) : !veteranStaffers ? (
            <StafferGridSkeleton count={6} />
          ) : veteranStaffers.length === 0 ? (
            <EmptyState
              icon="people"
              title="No veteran staffers yet"
              description="Staffers with military or veterans titles will show here once the directory has them."
            />
          ) : filteredVetStaffers.length === 0 ? (
            <div className="rounded-xl border bg-card px-6 py-10 text-center shadow-sm">
              <p className="text-base font-semibold text-foreground">No veteran staffers match “{vetStafferSearch.trim()}”</p>
              <Button variant="outline" className="mt-4" onClick={() => setVetStafferSearch("")}>
                Clear search
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredVetStaffers.slice(0, vetVisible).map((staffer) => {
                  const branch = detectMilitaryBranch(staffer.currentTitle, staffer.careerResearch);
                  return (
                    <StafferCard
                      key={staffer.id}
                      name={staffer.fullName}
                      title={staffer.currentTitle}
                      member={staffer.currentMemberName}
                      office={staffer.currentOffice}
                      chamber={staffer.chamber}
                      state={staffer.state}
                      email={staffer.email}
                      extra={
                        branch ? (
                          <Badge variant="outline" className="border-[#14253D]/20 bg-[#14253D]/5 text-[#14253D] dark:border-white/15 dark:bg-white/10 dark:text-white">
                            <Shield className="mr-1 h-3 w-3" aria-hidden />
                            {branch}
                          </Badge>
                        ) : undefined
                      }
                      onOpen={() => setSelectedVetStaffer(staffer)}
                      testId={`card-veteran-staffer-${staffer.id}`}
                    />
                  );
                })}
              </div>
              {filteredVetStaffers.length > vetVisible && (
                <div className="flex justify-center">
                  <Button variant="outline" onClick={() => setVetVisible((n) => n + VET_PAGE)} data-testid="button-vet-more">
                    Show more
                    <span className="ml-1.5 tabular-nums text-muted-foreground">
                      {(filteredVetStaffers.length - vetVisible).toLocaleString()} left
                    </span>
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {activeTab === "mine" && (
        <section className="space-y-4" aria-label="Staffers added by your firm">
          {(myError && !searchResult) || (statsError && !stats) ? (
            <LoadError
              what="your staffers"
              onRetry={() => {
                if (myError) refetchMine();
                if (statsError) refetchStats();
              }}
            />
          ) : !searchResult || !stats ? (
            <StafferGridSkeleton count={3} />
          ) : stats.totalStaffers === 0 ? (
            <EmptyState
              icon="people"
              title="Keep your own staffer notes"
              description="Add the staffers you know who aren't in the directory yet, with your own notes. Only your firm sees them."
              action={
                <Button onClick={() => setAddDialogOpen(true)} data-testid="button-add-staffer-empty">
                  <Plus className="mr-2 h-4 w-4" />
                  Add a staffer
                </Button>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-3 shadow-sm sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]">
                <div className="relative sm:col-span-2 lg:col-span-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search by name…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9"
                    aria-label="Search your staffers"
                    data-testid="input-search-name"
                  />
                </div>
                <Input
                  placeholder="Member…"
                  value={memberFilter}
                  onChange={(e) => setMemberFilter(e.target.value)}
                  aria-label="Filter by member"
                  data-testid="input-filter-member"
                />
                <Select value={chamberFilter} onValueChange={setChamberFilter}>
                  <SelectTrigger data-testid="select-filter-chamber" aria-label="Chamber">
                    <SelectValue placeholder="Chamber" />
                  </SelectTrigger>
                  <SelectContent>
                    {CHAMBERS.map((c) => (
                      <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={partyFilter} onValueChange={setPartyFilter}>
                  <SelectTrigger data-testid="select-filter-party" aria-label="Party">
                    <SelectValue placeholder="Party" />
                  </SelectTrigger>
                  <SelectContent>
                    {PARTIES.map((p) => (
                      <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={stateFilter} onValueChange={setStateFilter}>
                  <SelectTrigger data-testid="select-filter-state" aria-label="State">
                    <SelectValue placeholder="State" />
                  </SelectTrigger>
                  <SelectContent>
                    {US_STATES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {searchResult.staffers.length === 0 && !myPending ? (
                <div className="rounded-xl border bg-card px-6 py-10 text-center shadow-sm">
                  <p className="text-base font-semibold text-foreground">None of your staffers match</p>
                  <Button variant="outline" className="mt-4" onClick={clearMyFilters}>
                    Clear filters
                  </Button>
                </div>
              ) : (
                <>
                  <SectionHeader
                    className="mb-0"
                    title="Added by your firm"
                    count={searchResult.total ?? searchResult.staffers.length}
                    description="Only your firm sees these. Open one for its full profile and career map."
                  />
                  <div
                    className={`grid grid-cols-1 gap-4 transition-opacity md:grid-cols-2 xl:grid-cols-3 ${myPending ? "opacity-60" : ""}`}
                    aria-busy={myPending}
                  >
                    {searchResult.staffers.map((staffer) => (
                      <StafferCard
                        key={staffer.id}
                        name={staffer.name}
                        title={staffer.currentPosition}
                        member={staffer.currentMember}
                        office={staffer.currentOrganization}
                        chamber={staffer.chamber}
                        party={staffer.party}
                        state={staffer.state}
                        email={staffer.contactEmail}
                        extra={staffer.pathwayType ? <Badge variant="secondary">{staffer.pathwayType}</Badge> : undefined}
                        onOpen={() => navigate(`/staffers/${staffer.id}`)}
                        testId={`card-staffer-${staffer.id}`}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </section>
      )}
      <Dialog open={!!lsSelectedId} onOpenChange={(open) => { if (!open) { setLsSelectedId(null); setLsResearchResult(null); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2">
              <DialogTitle className="text-xl">{lsStafferDetail?.fullName || "Staffer Details"}</DialogTitle>
              {lsStafferDetail && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" data-testid="button-staffer-actions">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onClick={() => {
                        const firstName = lsStafferDetail.firstName || lsStafferDetail.fullName.split(" ")[0] || "";
                        const lastName = lsStafferDetail.lastName || lsStafferDetail.fullName.split(" ").slice(1).join(" ") || "";
                        const path = `/contacts?add=true&firstName=${encodeURIComponent(firstName)}&lastName=${encodeURIComponent(lastName)}&email=${encodeURIComponent(lsStafferDetail.email || "")}&title=${encodeURIComponent(lsStafferDetail.currentTitle || "")}&organization=${encodeURIComponent(lsStafferDetail.currentOffice || "")}`;
                        navigate(path);
                      }}
                      data-testid="menu-add-to-contacts"
                    >
                      <UserPlus className="h-4 w-4 mr-2" />
                      Add to Client Contacts
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        const stafferContent = `Staffer: ${lsStafferDetail.fullName}\nTitle: ${lsStafferDetail.currentTitle || ""}\nOffice: ${lsStafferDetail.currentOffice || ""}\nMember: ${lsStafferDetail.currentMemberName || ""}\nEmail: ${lsStafferDetail.email || ""}\nPhone: ${lsStafferDetail.phone || ""}\n${(lsStafferDetail as any).linkedinUrl ? "LinkedIn: " + (lsStafferDetail as any).linkedinUrl : ""}`;
                        navigate(`/admin/kb?addArticle=true&title=${encodeURIComponent(lsStafferDetail.fullName + " - Staffer Profile")}&content=${encodeURIComponent(stafferContent)}`);
                      }}
                      data-testid="menu-add-to-kb"
                    >
                      <Book className="h-4 w-4 mr-2" />
                      Knowledge Base
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        navigate(`/matters?addDoc=true&title=${encodeURIComponent(lsStafferDetail.fullName + " - Staffer Profile")}&content=${encodeURIComponent(`Staffer: ${lsStafferDetail.fullName}\nTitle: ${lsStafferDetail.currentTitle || ""}\nOffice: ${lsStafferDetail.currentOffice || ""}\nMember: ${lsStafferDetail.currentMemberName || ""}\nEmail: ${lsStafferDetail.email || ""}\nPhone: ${lsStafferDetail.phone || ""}\n${(lsStafferDetail as any).linkedinUrl ? "LinkedIn: " + (lsStafferDetail as any).linkedinUrl : ""}`)}`);
                      }}
                      data-testid="menu-add-to-research"
                    >
                      <FolderOpen className="h-4 w-4 mr-2" />
                      Research Project
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        const firstName = lsStafferDetail.firstName || lsStafferDetail.fullName.split(" ")[0] || "";
                        const lastName = lsStafferDetail.lastName || lsStafferDetail.fullName.split(" ").slice(1).join(" ") || "";
                        navigate(`/admin/clients?addClient=true&name=${encodeURIComponent(lsStafferDetail.fullName)}&contactName=${encodeURIComponent(firstName + " " + lastName)}&contactEmail=${encodeURIComponent(lsStafferDetail.email || "")}`);
                      }}
                      data-testid="menu-add-as-client"
                    >
                      <Building className="h-4 w-4 mr-2" />
                      Add as Client
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => {
                        const info = [
                          lsStafferDetail.fullName,
                          lsStafferDetail.currentTitle,
                          lsStafferDetail.currentOffice,
                          lsStafferDetail.email,
                          lsStafferDetail.phone,
                          (lsStafferDetail as any).linkedinUrl,
                        ].filter(Boolean).join("\n");
                        navigator.clipboard.writeText(info);
                        toast({ title: "Copied", description: "Staffer info copied to clipboard" });
                      }}
                      data-testid="menu-copy-info"
                    >
                      <Copy className="h-4 w-4 mr-2" />
                      Copy Info
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </DialogHeader>
          {lsStafferDetail ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                {lsStafferDetail.currentTitle && (
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Title</p>
                    <p className="text-sm">{lsStafferDetail.currentTitle}</p>
                  </div>
                )}
                {lsStafferDetail.currentMemberName && (
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Member</p>
                    <div className="mt-1 flex items-center gap-3">
                      <MemberPhoto
                        url={memberPhotos[lsStafferDetail.currentMemberName]}
                        name={lsStafferDetail.currentMemberName}
                        className="h-14 w-14"
                        iconClassName="h-5 w-5 text-muted-foreground"
                      />
                      <p className="text-sm">{lsStafferDetail.currentMemberName}</p>
                    </div>
                  </div>
                )}
                {lsStafferDetail.currentOffice && (
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Office</p>
                    <p className="text-sm">{lsStafferDetail.currentOffice}</p>
                  </div>
                )}
                {lsStafferDetail.chamber && (
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Chamber</p>
                    <Badge variant="outline" className={getChamberColor(lsStafferDetail.chamber)}>
                      {lsStafferDetail.chamber}
                    </Badge>
                  </div>
                )}
                {lsStafferDetail.party && (
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Party</p>
                    <Badge variant="outline" className={getPartyColor(lsStafferDetail.party)}>
                      {lsStafferDetail.party}
                    </Badge>
                  </div>
                )}
                {lsStafferDetail.state && (
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">State</p>
                    <p className="text-sm">{lsStafferDetail.state}{lsStafferDetail.district ? ` - District ${lsStafferDetail.district}` : ""}</p>
                  </div>
                )}
              </div>

              {(lsStafferDetail.email || lsStafferDetail.phone || lsStafferDetail.officeAddress || (lsStafferDetail as any).linkedinUrl) && (
                <div className="space-y-2">
                  <h4 className="font-medium text-sm">Contact Information</h4>
                  {lsStafferDetail.email && (
                    <p className="text-sm flex items-center gap-2">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      <a href={`mailto:${lsStafferDetail.email}`} className="text-primary hover:underline">{lsStafferDetail.email}</a>
                    </p>
                  )}
                  {lsStafferDetail.phone && (
                    <p className="text-sm flex items-center gap-2">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      {lsStafferDetail.phone}
                    </p>
                  )}
                  {lsStafferDetail.officeAddress && (
                    <p className="text-sm flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-muted-foreground" />
                      {lsStafferDetail.officeAddress}
                    </p>
                  )}
                  {(lsStafferDetail as any).linkedinUrl && (
                    <p className="text-sm flex items-center gap-2">
                      <Linkedin className="h-4 w-4 text-muted-foreground" />
                      <a href={(lsStafferDetail as any).linkedinUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline" data-testid="link-linkedin-profile">
                        {(lsStafferDetail as any).linkedinUrl}
                      </a>
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => lsStafferDetail && lsResearchMutation.mutate(lsStafferDetail)}
                  disabled={lsResearchMutation.isPending}
                  data-testid="button-research-career"
                >
                  {lsResearchMutation.isPending ? (
                    <><RefreshCw className="h-4 w-4 mr-2 animate-spin" /> Researching...</>
                  ) : (
                    <><Search className="h-4 w-4 mr-2" /> Research Career + LinkedIn</>
                  )}
                </Button>
                {!(lsStafferDetail as any).linkedinUrl && !lsResearchMutation.isPending && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => lsStafferDetail && linkedinLookupMutation.mutate(lsStafferDetail.legistormId)}
                    disabled={linkedinLookupLoading}
                    data-testid="button-find-linkedin"
                  >
                    {linkedinLookupLoading ? (
                      <><RefreshCw className="h-4 w-4 mr-2 animate-spin" /> Finding LinkedIn...</>
                    ) : (
                      <><Linkedin className="h-4 w-4 mr-2" /> Find LinkedIn Only</>
                    )}
                  </Button>
                )}
              </div>

              {lsResearchResult && (
                <div className="space-y-2">
                  <h4 className="font-medium text-sm flex items-center gap-2">
                    <Search className="h-4 w-4" />
                    Career Research
                  </h4>
                  <div className="p-4 rounded-md bg-muted/50 text-sm max-h-[400px] overflow-y-auto space-y-3">
                    {lsResearchResult.split(/\n{2,}/).map((block, bIdx) => {
                      const trimmed = block.trim();
                      if (!trimmed) return null;

                      if (trimmed.startsWith("### ")) {
                        const heading = trimmed.replace(/^###\s*/, "").replace(/\*\*/g, "").replace(/\[\d+\]/g, "");
                        return <h4 key={bIdx} className="font-semibold text-sm mt-3 first:mt-0 text-foreground">{heading}</h4>;
                      }
                      if (trimmed.startsWith("## ")) {
                        const heading = trimmed.replace(/^##\s*/, "").replace(/\*\*/g, "").replace(/\[\d+\]/g, "");
                        return <h3 key={bIdx} className="font-semibold text-base mt-3 first:mt-0 text-foreground">{heading}</h3>;
                      }

                      const lines = trimmed.split("\n");
                      const isList = lines.every(l => /^\s*[-*•]\s/.test(l) || !l.trim());
                      if (isList) {
                        return (
                          <ul key={bIdx} className="space-y-1 pl-1">
                            {lines.filter(l => l.trim()).map((line, lIdx) => {
                              const content = line.replace(/^\s*[-*•]\s*/, "")
                                .replace(/\[\d+\]/g, "")
                                .replace(/\*\*([^*]+)\*\*/g, "$1");
                              const parts = content.split(/\*\*([^*]+)\*\*/);
                              return (
                                <li key={lIdx} className="flex gap-2 text-muted-foreground leading-relaxed">
                                  <span className="text-muted-foreground/60 mt-0.5 shrink-0">-</span>
                                  <span>{renderFormattedText(content)}</span>
                                </li>
                              );
                            })}
                          </ul>
                        );
                      }

                      const cleanedText = trimmed.replace(/\[\d+\]/g, "");
                      return <p key={bIdx} className="text-muted-foreground leading-relaxed">{renderFormattedText(cleanedText)}</p>;
                    })}
                  </div>
                </div>
              )}

              {lsStafferDetail.positions && (lsStafferDetail.positions as any[]).length > 0 && (
                <div className="space-y-3">
                  <h4 className="font-medium text-sm flex items-center gap-2">
                    <History className="h-4 w-4" />
                    Position History ({(lsStafferDetail.positions as any[]).length})
                  </h4>
                  <div className="space-y-2">
                    {(lsStafferDetail.positions as any[]).map((pos: any, i: number) => {
                      const posStartYear = pos.startDate ? parseInt(pos.startDate.split("-")[0]) : null;
                      const posEndYear = pos.endDate ? parseInt(pos.endDate.split("-")[0]) : new Date().getFullYear();
                      const matchingBills = (lsStafferBills || []).filter((bill: any) => {
                        if (!bill.yearStart && !bill.yearEnd) {
                          if (bill.positionMemberName && pos.memberName) {
                            return bill.positionMemberName.toLowerCase().includes(pos.memberName.toLowerCase().split(" ").pop() || "");
                          }
                          return false;
                        }
                        const billStart = bill.yearStart || bill.yearEnd;
                        const billEnd = bill.yearEnd || bill.yearStart;
                        if (posStartYear && posEndYear) {
                          return billStart <= posEndYear && billEnd >= posStartYear;
                        }
                        return false;
                      });

                      return (
                        <div key={pos.id || i} className="p-3 rounded-md bg-muted/50 space-y-2 hover-elevate group/pos">
                          <div className="flex items-start gap-3">
                            <div className={`h-2 w-2 mt-2 rounded-full shrink-0 ${pos.isCurrent ? "bg-primary" : "bg-muted-foreground/50"}`} />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium">{pos.title}</p>
                              {pos.memberName && (
                                <p className="text-xs text-muted-foreground flex items-center gap-1">
                                  <User className="h-3 w-3" />
                                  {pos.memberName}
                                  {pos.chamber && <Badge variant="outline" className="ml-1 text-[10px] py-0 px-1">{pos.chamber}</Badge>}
                                  {pos.state && <span className="text-muted-foreground/70">({pos.state}{pos.district ? `-${pos.district}` : ""})</span>}
                                </p>
                              )}
                              {pos.officeName && !pos.memberName && (
                                <p className="text-xs text-muted-foreground flex items-center gap-1">
                                  <Building2 className="h-3 w-3" />
                                  {pos.officeName}
                                </p>
                              )}
                              <p className="text-xs text-muted-foreground mt-1">
                                {pos.startDate || "Unknown"} - {pos.isCurrent ? "Present" : pos.endDate || "Unknown"}
                              </p>
                            </div>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="shrink-0 opacity-0 group-hover/pos:opacity-100 focus:opacity-100 transition-opacity" data-testid={`button-position-actions-${i}`}>
                                  <MoreHorizontal className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() => {
                                    const firstName = lsStafferDetail?.firstName || lsStafferDetail?.fullName.split(" ")[0] || "";
                                    const lastName = lsStafferDetail?.lastName || lsStafferDetail?.fullName.split(" ").slice(1).join(" ") || "";
                                    navigate(`/contacts?add=true&firstName=${encodeURIComponent(firstName)}&lastName=${encodeURIComponent(lastName)}&email=${encodeURIComponent(lsStafferDetail?.email || "")}&title=${encodeURIComponent(pos.title || "")}&organization=${encodeURIComponent(pos.officeName || "")}`);
                                  }}
                                  data-testid={`menu-position-add-contact-${i}`}
                                >
                                  <UserPlus className="h-4 w-4 mr-2" />
                                  Add to Client Contacts
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => {
                                    const posContent = `${lsStafferDetail?.fullName || ""}\nPosition: ${pos.title}\nMember: ${pos.memberName || "N/A"}\nOffice: ${pos.officeName || "N/A"}\nChamber: ${pos.chamber || "N/A"}\nState: ${pos.state || "N/A"}\nPeriod: ${pos.startDate || "?"} - ${pos.isCurrent ? "Present" : pos.endDate || "?"}`;
                                    navigate(`/admin/kb?addArticle=true&title=${encodeURIComponent(`${lsStafferDetail?.fullName || ""} - ${pos.title}`)}&content=${encodeURIComponent(posContent)}`);
                                  }}
                                  data-testid={`menu-position-add-kb-${i}`}
                                >
                                  <Book className="h-4 w-4 mr-2" />
                                  Knowledge Base
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => {
                                    const positionInfo = `${lsStafferDetail?.fullName || ""} - ${pos.title}${pos.memberName ? ` under ${pos.memberName}` : ""}${pos.officeName ? ` at ${pos.officeName}` : ""} (${pos.startDate || "?"} - ${pos.isCurrent ? "Present" : pos.endDate || "?"})`;
                                    navigate(`/matters?addDoc=true&title=${encodeURIComponent(positionInfo)}&content=${encodeURIComponent(`Position: ${pos.title}\nMember: ${pos.memberName || "N/A"}\nOffice: ${pos.officeName || "N/A"}\nChamber: ${pos.chamber || "N/A"}\nState: ${pos.state || "N/A"}\nPeriod: ${pos.startDate || "?"} - ${pos.isCurrent ? "Present" : pos.endDate || "?"}`)}`);
                                  }}
                                  data-testid={`menu-position-add-research-${i}`}
                                >
                                  <FolderOpen className="h-4 w-4 mr-2" />
                                  Research Project
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => {
                                    navigate(`/admin/clients?addClient=true&name=${encodeURIComponent(lsStafferDetail?.fullName || "")}&contactName=${encodeURIComponent(lsStafferDetail?.fullName || "")}&contactEmail=${encodeURIComponent(lsStafferDetail?.email || "")}`);
                                  }}
                                  data-testid={`menu-position-add-client-${i}`}
                                >
                                  <Building className="h-4 w-4 mr-2" />
                                  Add as Client
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => {
                                    const positionInfo = `${pos.title}${pos.memberName ? ` - ${pos.memberName}` : ""}${pos.officeName ? ` - ${pos.officeName}` : ""} (${pos.startDate || "?"} - ${pos.isCurrent ? "Present" : pos.endDate || "?"})`;
                                    navigator.clipboard.writeText(positionInfo);
                                    toast({ title: "Copied", description: "Position info copied to clipboard" });
                                  }}
                                  data-testid={`menu-position-copy-${i}`}
                                >
                                  <Copy className="h-4 w-4 mr-2" />
                                  Copy Info
                                </DropdownMenuItem>
                                {pos.memberName && (
                                  <DropdownMenuItem
                                    onClick={() => {
                                      navigate(`/congress?search=${encodeURIComponent(pos.memberName)}`);
                                    }}
                                    data-testid={`menu-position-view-member-${i}`}
                                  >
                                    <User className="h-4 w-4 mr-2" />
                                    View Member
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                          {matchingBills.length > 0 && (
                            <div className="ml-5 pl-3 border-l-2 border-muted-foreground/20">
                              <p className="text-[11px] font-medium text-muted-foreground mb-1 flex items-center gap-1">
                                <FileText className="h-3 w-3" />
                                Bills ({matchingBills.length})
                              </p>
                              <div className="flex flex-wrap gap-1">
                                {matchingBills.map((bill: any) => (
                                  <Badge key={bill.id} variant="outline" className="text-[10px] py-0 px-1.5" data-testid={`badge-bill-${bill.id}`}>
                                    {bill.billType?.toUpperCase()}.{bill.billNumber}
                                    {bill.role && <span className="ml-1 text-muted-foreground/70">({bill.role})</span>}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Sheet open={!!selectedVetStaffer} onOpenChange={(open) => { if (!open) { setSelectedVetStaffer(null); setVetStafferResearchResult(null); } }}>
        <SheetContent className="sm:max-w-[500px] overflow-y-auto">
          {selectedVetStaffer && (
            <>
              <SheetHeader>
                <div className="flex items-center justify-between gap-2">
                  <SheetTitle className="flex items-center gap-3">
                    <Avatar className="h-14 w-14">
                      <AvatarImage src={getAvatarUrl(selectedVetStaffer.fullName)} alt={selectedVetStaffer.fullName} />
                      <AvatarFallback className="bg-primary/10 text-lg font-semibold text-primary">{getInitials(selectedVetStaffer.fullName)}</AvatarFallback>
                    </Avatar>
                    <div>
                      <span className="text-lg">{selectedVetStaffer.fullName}</span>
                      {selectedVetStaffer.currentTitle && (
                        <div className="mt-1">
                          <Badge variant="secondary" className="text-xs">{selectedVetStaffer.currentTitle}</Badge>
                        </div>
                      )}
                      {(() => {
                        const branch = detectMilitaryBranch(selectedVetStaffer.currentTitle, selectedVetStaffer.careerResearch);
                        return branch ? (
                          <div className="mt-1">
                            <Badge variant="outline" className="text-xs">
                              <Shield className="h-3 w-3 mr-1" />
                              {branch}
                            </Badge>
                          </div>
                        ) : null;
                      })()}
                    </div>
                  </SheetTitle>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" data-testid="button-vet-staffer-actions">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onClick={() => {
                          const parts = selectedVetStaffer.fullName.split(" ");
                          const firstName = parts[0] || "";
                          const lastName = parts.slice(1).join(" ") || "";
                          navigate(`/contacts?add=true&firstName=${encodeURIComponent(firstName)}&lastName=${encodeURIComponent(lastName)}&email=${encodeURIComponent(selectedVetStaffer.email || "")}&title=${encodeURIComponent(selectedVetStaffer.currentTitle || "")}&organization=${encodeURIComponent(selectedVetStaffer.currentOffice || "")}`);
                        }}
                        data-testid="menu-vet-add-to-contacts"
                      >
                        <UserPlus className="h-4 w-4 mr-2" />
                        Add to Client Contacts
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => {
                          const stafferContent = `Staffer: ${selectedVetStaffer.fullName}\nTitle: ${selectedVetStaffer.currentTitle || ""}\nOffice: ${selectedVetStaffer.currentOffice || ""}\nMember: ${selectedVetStaffer.currentMemberName || ""}\nEmail: ${selectedVetStaffer.email || ""}\nPhone: ${selectedVetStaffer.phone || ""}`;
                          navigate(`/admin/kb?addArticle=true&title=${encodeURIComponent(selectedVetStaffer.fullName + " - Veteran Staffer Profile")}&content=${encodeURIComponent(stafferContent)}`);
                        }}
                        data-testid="menu-vet-add-to-kb"
                      >
                        <Book className="h-4 w-4 mr-2" />
                        Knowledge Base
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => {
                          const stafferContent = `Staffer: ${selectedVetStaffer.fullName}\nTitle: ${selectedVetStaffer.currentTitle || ""}\nOffice: ${selectedVetStaffer.currentOffice || ""}\nMember: ${selectedVetStaffer.currentMemberName || ""}\nEmail: ${selectedVetStaffer.email || ""}\nPhone: ${selectedVetStaffer.phone || ""}`;
                          navigate(`/matters?addDoc=true&title=${encodeURIComponent(selectedVetStaffer.fullName + " - Veteran Staffer Profile")}&content=${encodeURIComponent(stafferContent)}`);
                        }}
                        data-testid="menu-vet-add-to-research"
                      >
                        <FolderOpen className="h-4 w-4 mr-2" />
                        Research Project
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => {
                          const parts = selectedVetStaffer.fullName.split(" ");
                          const firstName = parts[0] || "";
                          const lastName = parts.slice(1).join(" ") || "";
                          navigate(`/admin/clients?addClient=true&name=${encodeURIComponent(selectedVetStaffer.fullName)}&contactName=${encodeURIComponent(firstName + " " + lastName)}&contactEmail=${encodeURIComponent(selectedVetStaffer.email || "")}`);
                        }}
                        data-testid="menu-vet-add-as-client"
                      >
                        <Building className="h-4 w-4 mr-2" />
                        Add as Client
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => {
                          const info = [
                            selectedVetStaffer.fullName,
                            selectedVetStaffer.currentTitle,
                            selectedVetStaffer.currentOffice,
                            selectedVetStaffer.currentMemberName ? "Office of " + selectedVetStaffer.currentMemberName : null,
                            selectedVetStaffer.email,
                            selectedVetStaffer.phone,
                          ].filter(Boolean).join("\n");
                          navigator.clipboard.writeText(info);
                          toast({ title: "Copied", description: "Staffer info copied to clipboard" });
                        }}
                        data-testid="menu-vet-copy-info"
                      >
                        <Copy className="h-4 w-4 mr-2" />
                        Copy Info
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <SheetDescription>Veteran Staffer Details</SheetDescription>
              </SheetHeader>
              <div className="space-y-4 mt-6">
                <div className="space-y-3">
                  <h4 className="text-sm font-medium flex items-center gap-2">
                    <Briefcase className="h-4 w-4" />
                    Current Position
                  </h4>
                  {selectedVetStaffer.currentMemberName && (
                    <div className="flex items-center gap-3">
                      <MemberPhoto
                        url={memberPhotos[selectedVetStaffer.currentMemberName]}
                        name={selectedVetStaffer.currentMemberName}
                        className="h-14 w-14"
                        iconClassName="h-5 w-5 text-muted-foreground"
                      />
                      <span className="text-sm">Office of {selectedVetStaffer.currentMemberName}</span>
                    </div>
                  )}
                  {selectedVetStaffer.currentOffice && !selectedVetStaffer.currentMemberName && (
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm">{selectedVetStaffer.currentOffice}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 flex-wrap">
                    {selectedVetStaffer.chamber && (
                      <Badge variant="outline" className="text-xs">{selectedVetStaffer.chamber}</Badge>
                    )}
                    {selectedVetStaffer.state && (
                      <span className="text-sm text-muted-foreground">{selectedVetStaffer.state}</span>
                    )}
                  </div>
                </div>

                <Separator />

                <div className="space-y-3">
                  <h4 className="text-sm font-medium flex items-center gap-2">
                    <Mail className="h-4 w-4" />
                    Contact
                  </h4>
                  {selectedVetStaffer.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      <a href={`mailto:${selectedVetStaffer.email}`} className="text-sm hover:text-primary">{selectedVetStaffer.email}</a>
                    </div>
                  )}
                  {selectedVetStaffer.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      <a href={`tel:${selectedVetStaffer.phone}`} className="text-sm hover:text-primary">{selectedVetStaffer.phone}</a>
                    </div>
                  )}
                  {selectedVetStaffer.linkedinUrl && (
                    <div className="flex items-center gap-2">
                      <ExternalLink className="h-4 w-4 text-muted-foreground" />
                      <a href={selectedVetStaffer.linkedinUrl} target="_blank" rel="noopener noreferrer" className="text-sm hover:text-primary">LinkedIn Profile</a>
                    </div>
                  )}
                  {!selectedVetStaffer.email && !selectedVetStaffer.phone && !selectedVetStaffer.linkedinUrl && (
                    <p className="text-sm text-muted-foreground">No contact information available</p>
                  )}
                </div>

                <Separator />

                <div className="space-y-3">
                  <h4 className="text-sm font-medium flex items-center gap-2">
                    <Search className="h-4 w-4" />
                    Background Research
                  </h4>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => vetStafferResearchMutation.mutate(selectedVetStaffer)}
                    disabled={vetStafferResearchMutation.isPending}
                    data-testid="button-research-veteran-staffer"
                  >
                    {vetStafferResearchMutation.isPending ? (
                      <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Researching...</>
                    ) : (
                      <><Search className="h-4 w-4 mr-2" /> Research Career + Background</>
                    )}
                  </Button>
                  {(vetStafferResearchResult || selectedVetStaffer.careerResearch) && (
                    <div className="p-4 rounded-md bg-muted/50 text-sm max-h-[300px] overflow-y-auto space-y-2">
                      {renderMarkdownBlock(vetStafferResearchResult || selectedVetStaffer.careerResearch || "")}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </PageShell>
  );
}
