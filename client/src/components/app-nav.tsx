import { Appearance, CapitolMark, SidebarFoot } from "./landmarks";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Book,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Database,
  Eye,
  FolderOpen,
  House,
  Landmark,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Cpu,
  Map as MapIcon,
  Megaphone,
  Mic,
  MonitorPlay,
  Newspaper,
  Rocket,
  ScrollText,
  Settings,
  Share2,
  MessageCircleQuestion,
  Target,
  Layers,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useFeedCounts } from "@/hooks/use-feed-counts";
import type { FeedKey } from "@/lib/feeds-seen";
import { GaMark } from "@/components/ga-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// ─── Navigation model ─────────────────────────────────────────────────────────

interface NavPage {
  title: string;
  url: string;
  icon: LucideIcon;
  tourId: string;
}

// One row of the sidebar. A single page navigates on click; several pages open
// a floating menu (the page underneath stays put).
interface NavItem {
  key: string;
  label: string;
  icon: LucideIcon;
  pages: NavPage[];
  /** Badge: what's new today since the page was last opened. */
  count?: { feed: FeedKey; label: string };
}

interface NavGroup {
  label: string;
  items: NavItem[];
  /** Pinned to the bottom of the sidebar. */
  foot?: boolean;
}

const page = (title: string, url: string, icon: LucideIcon, tourId: string): NavPage => ({ title, url, icon, tourId });

const single = (key: string, label: string, p: NavPage, count?: NavItem["count"]): NavItem => ({ key, label, icon: p.icon, pages: [p], count });

const CLIENT_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      single("today", "Today", page("Today", "/dashboard", House, "dashboard")),
      single("strategy", "Strategy Map", page("Strategy Map and Board", "/strategy", Target, "strategy")),
      {
        key: "people",
        label: "People",
        icon: Users,
        pages: [
          page("Contacts", "/contacts", Users, "contacts"),
          page("Your Clients", "/onboarding?step=clients", Building2, "firm-clients"),
          page("Staff Directory", "/staffers", Briefcase, "staffers"),
          page("Members of Congress", "/network", Landmark, "network"),
          page("Media Directory", "/media", Mic, "media"),
          page("Power Search", "/power-search", Zap, "power-search"),
          page("Client Portals", "/portals", Share2, "portals"),
        ],
      },
      single("research", "Research", page("Research Projects", "/matters", FolderOpen, "matters")),
      {
        key: "briefings",
        label: "Briefings",
        icon: Layers,
        count: { feed: "questions", label: "new answers" },
        pages: [
          page("Should I be worried?", "/briefs", MessageCircleQuestion, "briefs"),
          page("New brief", "/briefs/new", ScrollText, "new-brief"),
          page("Topic Cards", "/cards", Layers, "cards"),
        ],
      },
    ],
  },
  {
    label: "Monitor",
    items: [
      {
        key: "bills",
        label: "Bills",
        icon: ScrollText,
        pages: [
          page("Tracked Bills", "/bills", ScrollText, "bills"),
          page("State Map", "/states", MapIcon, "states"),
          page("Bill Mapping", "/bill-mapping", MapPin, "bill-mapping"),
        ],
      },
      single("hearings", "Hearings", page("Hearings & Schedules", "/schedules", CalendarDays, "schedules")),
      single("news", "News", page("News", "/news", Newspaper, "news"), { feed: "news", label: "new important stories" }),
      single("press", "Press", page("Press Releases", "/press-releases", Megaphone, "press-releases"), {
        feed: "press",
        label: "new releases from your agencies",
      }),
      {
        key: "explore",
        label: "Explore",
        icon: BarChart3,
        pages: [
          page("Prediction Markets", "/predictions", BarChart3, "predictions"),
          page("AI Affairs", "/ai-affairs", Cpu, "ai-affairs"),
        ],
      },
    ],
  },
  { label: "Help", foot: true, items: [single("knowledge", "Help", page("Help Center", "/kb", Book, "kb"))] },
];

// In the account menu (top right) and at the end of the phone menu.
const SETTINGS_ITEM: NavItem = {
  key: "settings",
  label: "Settings",
  icon: Settings,
  pages: [
    page("Settings", "/settings", Settings, "settings"),
    page("Sources", "/sources", Database, "sources"),
    page("Security", "/security", Lock, "security"),
  ],
};

const ADMIN_GROUPS: NavGroup[] = [
  {
    label: "Admin",
    items: [
      page("Dashboard", "/admin", LayoutDashboard, "admin-dashboard"),
      page("Business Dev", "/admin/business-dev", Rocket, "admin-business-dev"),
      page("Applications", "/admin/applications", ClipboardList, "admin-applications"),
      page("Clients", "/admin/clients", Building2, "admin-clients"),
      page("Users", "/admin/users", Users, "admin-users"),
      page("Sources", "/sources", Database, "admin-sources"),
      page("Knowledge Base", "/admin/kb", Book, "admin-kb"),
      page("Tech Stack", "/admin/tech", Zap, "admin-tech"),
      page("Demo Videos", "/admin/demos", MonitorPlay, "admin-demos"),
      page("Demo Access Log", "/admin/demo-access", Eye, "admin-demo-access"),
      page("Security", "/admin/security", Lock, "admin-security"),
      page("Settings", "/admin/settings", Settings, "admin-settings"),
    ].map((p) => single(p.tourId, p.title, p)),
  },
];

interface UserRole {
  isSuperAdmin: boolean;
  clientName?: string;
  role?: string;
  impersonatingClientId?: string;
  impersonatingClientName?: string;
}

function isActiveUrl(location: string, url: string) {
  return location === url || location.startsWith(url + "/");
}

// Longest matching URL wins, so "/admin/kb" doesn't count as "/admin".
function matchLocation(groups: NavGroup[], location: string): { group: NavGroup; item: NavItem; page: NavPage } | null {
  let best: { group: NavGroup; item: NavItem; page: NavPage } | null = null;
  for (const group of groups) {
    for (const item of group.items) {
      for (const p of item.pages) {
        if (isActiveUrl(location, p.url) && (!best || p.url.length > best.page.url.length)) best = { group, item, page: p };
      }
    }
  }
  return best;
}

function useNavModel() {
  const { user, logout } = useAuth();
  const { data: userRole } = useQuery<UserRole>({ queryKey: ["/api/user/role"], enabled: !!user });

  const isSuperAdmin = !!userRole?.isSuperAdmin;
  const isImpersonating = isSuperAdmin && !!userRole?.impersonatingClientId;
  const isClientView = !isSuperAdmin || isImpersonating;

  const groups = isClientView ? CLIENT_GROUPS : ADMIN_GROUPS;
  const workspaceName = !isClientView
    ? "Platform admin"
    : (isImpersonating ? userRole?.impersonatingClientName : userRole?.clientName) || "";

  const initials =
    user?.firstName && user?.lastName
      ? `${user.firstName[0]}${user.lastName[0]}`.toUpperCase()
      : user?.email?.[0]?.toUpperCase() || "U";
  const displayName = user?.firstName && user?.lastName ? `${user.firstName} ${user.lastName}` : user?.email || "User";
  const roleLabel = isSuperAdmin ? "Super admin" : userRole?.role || "Member";

  return { groups, isClientView, workspaceName, user, logout, initials, displayName, roleLabel };
}

// ─── Pieces ───────────────────────────────────────────────────────────────────

function PageLinks({ pages, location, onNavigate }: { pages: NavPage[]; location: string; onNavigate?: () => void }) {
  return (
    <ul className="space-y-0.5">
      {pages.map((p) => {
        const active = isActiveUrl(location, p.url) && !pages.some(other => other.url.length > p.url.length && isActiveUrl(location, other.url));
        return (
          <li key={p.url}>
            <Link
              href={p.url}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              data-testid={`nav-${p.tourId}`}
              data-tour={p.tourId}
              className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
                active
                  ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                  : "text-sidebar-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <p.icon className={`h-4 w-4 shrink-0 ${active ? "" : "text-muted-foreground"}`} />
              <span className="truncate">{p.title}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// The account menu (top right): Settings, Sources and Security, then Log out.
export function UserMenu({ side = "bottom" }: { side?: "right" | "top" | "bottom" }) {
  const { user, logout, initials, displayName, roleLabel, workspaceName, isClientView } = useNavModel();
  const [appearance, setAppearance] = useState(false);
  const pages = isClientView ? SETTINGS_ITEM.pages : [page("Settings", "/admin/settings", Settings, "admin-settings")];
  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          aria-label="Account menu"
          data-testid="button-user-menu"
        >
          <Avatar className="h-8 w-8">
            <AvatarImage src={user?.profileImageUrl || undefined} className="object-cover" />
            <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{initials}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side={side} align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-semibold">{displayName}</p>
          <p className="truncate text-xs text-muted-foreground">
            {roleLabel}
            {workspaceName && <> · {workspaceName}</>}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {user?.id && <DropdownMenuItem onSelect={() => setAppearance(true)}><Settings className="mr-2 h-4 w-4" />Appearance</DropdownMenuItem>}
        {pages.map((p) => (
          <DropdownMenuItem key={p.url} asChild>
            <Link href={p.url} data-testid={`menu-${p.tourId}`}>
              <p.icon className="mr-2 h-4 w-4" />
              {p.title}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => logout()} className="text-destructive" data-testid="menu-logout">
          <LogOut className="mr-2 h-4 w-4" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    {appearance && user?.id && <Appearance key={user.id} id={String(user.id)} close={() => setAppearance(false)} />}
    </>
  );
}

// Where you are, at the left of the top bar: "Workspace / People / Contacts".
export function Breadcrumb() {
  const [location] = useLocation();
  const { groups, isClientView } = useNavModel();
  const all = isClientView ? [...groups, { label: "Settings", items: [SETTINGS_ITEM] }] : groups;
  const here = matchLocation(all, location);
  if (!here) return null;
  const { group, item, page: current } = here;
  const parts = [group.label, item.label, ...(item.pages.length > 1 ? [current.title] : [])].filter((p, i, a) => p !== a[i - 1]);
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 truncate max-[980px]:hidden">
      <ol className="flex items-center gap-2 whitespace-nowrap text-[14px] text-slate-300">
        {parts.map((p, i) => (
          <li key={p} className={i === parts.length - 1 ? "truncate font-semibold text-white" : "flex items-center gap-2"}>
            {p}
            {i < parts.length - 1 && <span aria-hidden>/</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

// ─── Sidebar + floating menus ────────────────────────────────────────────────
// Always navy, in both themes. Up to 760px wide it's a rail of icons, and the
// phone menu below lists everything with its labels.

function NavRow({
  item,
  current,
  menuOpen,
  onToggleMenu,
  count,
  location,
  children,
}: {
  item: NavItem;
  current: boolean;
  menuOpen: boolean;
  onToggleMenu: () => void;
  count: number;
  location: string;
  children?: ReactNode;
}) {
  const hasMenu = item.pages.length > 1;
  const className = `flex w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white items-center gap-2.5 rounded-[5px] px-2.5 py-[9px] text-left text-[14px] leading-5 transition-colors max-[760px]:justify-center max-[760px]:px-1.5 max-[760px]:py-3 ${
    current
      ? "bg-gradient-to-r from-[#e6bd69] to-[#f8e1a1] font-semibold text-[#081927]"
      : menuOpen
        ? "bg-[#233b55] text-white"
        : "text-[#c4d1df] hover:bg-[#233b55] hover:text-white"
  }`;
  const content = (
    <>
      <span className="relative shrink-0">
        <item.icon className="h-[18px] w-[18px]" strokeWidth={1.65} aria-hidden />
        {count > 0 && <span className="absolute -right-1 -top-1 hidden h-2 w-2 rounded-full bg-[#64bce5] max-[760px]:block" aria-hidden />}
      </span>
      <span className="min-w-0 flex-1 max-[760px]:hidden">{item.label}</span>
      {count > 0 && (
        <span
          className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#64bce5] px-1 text-[10px] font-bold leading-none text-[#14263e] max-[760px]:hidden"
          data-testid={`nav-${item.key}-count`}
        >
          {count > 9 ? "9+" : count}
        </span>
      )}
      {hasMenu && <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70 max-[760px]:hidden" aria-hidden />}
    </>
  );

  if (!hasMenu) {
    const p = item.pages[0];
    return (
      <li>
        <Link
          href={p.url}
          className={className}
          aria-current={isActiveUrl(location, p.url) && current ? "page" : undefined}
          aria-label={count > 0 ? `${p.title}, ${count} ${item.count?.label}` : p.title}
          title={count > 0 ? `${count} ${item.count?.label} since you last looked` : p.title}
          data-testid={`nav-${p.tourId}`}
          data-tour={p.tourId}
        >
          {content}
        </Link>
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        onClick={onToggleMenu}
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? `nav-menu-${item.key}` : undefined}
        aria-label={count > 0 ? `${item.label}, ${count} ${item.count?.label}` : item.label}
        title={item.label}
        className={className}
        data-testid={`nav-section-${item.key}`}
      >
        {content}
      </button>
      {children}
    </li>
  );
}

export function AppNav() {
  const [location] = useLocation();
  const { groups, isClientView, workspaceName, user } = useNavModel();
  const counts = useFeedCounts(isClientView);
  const [menu, setMenu] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);

  const current = matchLocation(groups, location)?.item.key ?? null;

  // The menu floats over the page: picking a page, clicking away or Esc closes it.
  useEffect(() => setMenu(null), [location]);
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(null);
      navRef.current?.querySelector<HTMLElement>(`[data-testid="nav-section-${menu}"]`)?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  return (
    <nav
      ref={navRef}
      aria-label="Main"
      className="ga-ui relative z-40 flex h-full w-[208px] shrink-0 flex-col bg-[#091927] text-[#dbe6ee] max-[1100px]:w-[180px] max-[760px]:w-[62px]"
    >
      <Link
        href={isClientView ? "/dashboard" : "/admin"}
        aria-label="GovernmentAffairs.io home"
        className="flex h-[69px] shrink-0 items-center justify-center gap-1.5 border-b border-white/10 rounded-md text-white max-[760px]:mx-auto max-[760px]:h-[58px]"
      >
        <CapitolMark />
        <span className="font-[Georgia,serif] text-[15px] font-bold tracking-[-0.6px] max-[1100px]:text-[13px] max-[760px]:hidden">
          GovernmentAffairs.io
          <span className="block font-sans whitespace-nowrap text-[5.8px] font-semibold uppercase tracking-[0.2px] text-[#d9e1eb] max-[1100px]:text-[5px] max-[1100px]:tracking-normal">Government Affairs Research Workspace</span>
        </span>
      </Link>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-3.5 pb-4 pt-1.5 max-[760px]:px-2">
        {groups.map((g) => (
          <div key={g.label} className={g.foot ? "mt-auto pt-3" : "mb-3"}>
            {!g.foot && (
              <p className="px-[9px] pb-[5px] pt-2 text-[10px] font-bold uppercase tracking-[1.2px] text-[#93a8bf] max-[760px]:hidden">{g.label}</p>
            )}
            <ul className="space-y-0.5" aria-label={g.label}>
              {g.items.map((item) => (
                <NavRow
                  key={item.key}
                  item={item}
                  current={current === item.key}
                  menuOpen={menu === item.key}
                  onToggleMenu={() => setMenu(menu === item.key ? null : item.key)}
                  // The page you're on has nothing unseen.
                  count={item.count && (current !== item.key || (item.key === "briefings" && isActiveUrl(location, "/cards"))) ? counts[item.count.feed] ?? 0 : 0}
                  location={location}
                >
                  {/* Overlays the page instead of pushing it. */}
                  {menu === item.key && (
                    <div
                      id={`nav-menu-${item.key}`}
                      className="absolute left-full top-0 flex h-full w-60 flex-col border-r bg-card text-foreground shadow-xl animate-in fade-in-0 slide-in-from-left-2 duration-150"
                    >
                      <div className="px-4 pb-3 pt-6">
                        <p className="text-[15px] font-bold tracking-tight">{item.label}</p>
                        {workspaceName && <p className="truncate text-xs text-muted-foreground">{workspaceName}</p>}
                      </div>
                      <div className="flex-1 overflow-y-auto px-2 pb-4 pt-1">
                        <PageLinks pages={item.pages} location={location} onNavigate={() => setMenu(null)} />
                      </div>
                    </div>
                  )}
                </NavRow>
              ))}
            </ul>
          </div>
        ))}
        <SidebarFoot id={String(user?.id ?? "")} />
      </div>
    </nav>
  );
}

// ─── Mobile: full menu in a sheet ─────────────────────────────────────────────

export function MobileNav({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [location] = useLocation();
  const { groups, isClientView, workspaceName, displayName, roleLabel } = useNavModel();
  const close = () => onOpenChange(false);
  const listed = new Set<string>();
  const sections = [
    ...groups.map((g) => ({ label: g.label, pages: g.items.flatMap((i) => i.pages) })),
    ...(isClientView ? [{ label: "Settings", pages: SETTINGS_ITEM.pages }] : []),
  ]
    .map((sec) => ({
      ...sec,
      pages: sec.pages.filter((p) => (listed.has(p.url) ? false : (listed.add(p.url), true))),
    }))
    .filter((sec) => sec.pages.length > 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="ga-ui flex w-72 flex-col gap-0 p-0">
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <div className="flex items-center gap-2.5 border-b px-4 py-4">
          <GaMark size={30} />
          <div className="min-w-0 leading-tight">
            <p className="text-[15px] font-bold tracking-tight">
              GovernmentAffairs<span className="text-[#078ACB]">.io</span>
            </p>
            {workspaceName && <p className="truncate text-xs text-muted-foreground">{workspaceName}</p>}
          </div>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-2 py-4">
          {sections.map((s) => (
            <div key={s.label}>
              <p className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {s.label}
              </p>
              <PageLinks pages={s.pages} location={location} onNavigate={close} />
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3 border-t px-4 py-3">
          <UserMenu side="top" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{displayName}</p>
            <p className="truncate text-xs text-muted-foreground">{roleLabel}</p>
          </div>
          <ThemeToggle />
        </div>
      </SheetContent>
    </Sheet>
  );
}
