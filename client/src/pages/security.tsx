import { useState, type ComponentType, type ReactNode } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  Building2,
  Clock,
  Database,
  FileText,
  Globe,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MailCheck,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  ToggleRight,
  UserCog,
  Users,
} from "lucide-react";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Security (Nov 2026 redesign). Every statement here must stay true — if a
// protection changes, change the copy. Counts come from
// GET /api/security/overview; the rest describes how the app works.

type Overview = {
  team: { members: number; admins: number; pendingInvites: number; canManage: boolean };
  sharing: { portalsLive: number; portalsTotal: number; cardsShared: number; answerLinks: number };
  session: { expiresAt: string | null };
};

type View = "firm" | "protections" | "data";

const BAND_TAB =
  "rounded-md px-3 py-1 text-white/75 hover:text-white data-[state=active]:bg-white data-[state=active]:text-[#14253D] data-[state=active]:shadow-sm";

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

type Icon = ComponentType<{ className?: string }>;

const PROTECTIONS: { icon: Icon; title: string; body: string }[] = [
  {
    icon: Lock,
    title: "Encrypted connection",
    body: "Every page and request travels over HTTPS, so no one between you and us can read it.",
  },
  {
    icon: Database,
    title: "Encrypted storage",
    body: "Your data sits in a managed database in the U.S. (Supabase, in Oregon) that is encrypted on disk.",
  },
  {
    icon: KeyRound,
    title: "Passwords are never stored",
    body: "We keep only a scrambled fingerprint of your password (bcrypt), never the password itself. Passwords need at least 8 characters, and after 8 wrong tries sign-in pauses for 15 minutes.",
  },
  {
    icon: Clock,
    title: "Sign-ins that end",
    body: "Your sign-in lives in a secure cookie that page scripts can't read, and it lasts a week. Signing out ends it on our side too.",
  },
  {
    icon: Building2,
    title: "Your firm's work stays with your firm",
    body: "Your clients, projects, cards and answers are saved under your firm, and the app checks your firm before it shows them.",
  },
  {
    icon: UserCog,
    title: "Admins decide who's in",
    body: "Your firm's admins invite people, change roles and remove someone. Our own support team can do the same when helping your firm. The Team page won't let you remove your last admin.",
  },
  {
    icon: MailCheck,
    title: "Invite and reset links that expire",
    body: "Invite links work once and expire in 7 days. Password reset links work once, expire in an hour and are saved only as a fingerprint. Setting a new password signs you out everywhere else.",
  },
  {
    icon: ToggleRight,
    title: "You control what's public",
    body: "Portals set up during onboarding start switched off, and any portal can be switched off in Client Portals. Cards stay private until you share them, and Stop sharing turns the link off at once.",
  },
  {
    icon: Server,
    title: "Keys kept out of the app",
    body: "Our keys for data providers are held by our hosting service, never in the app's code, and never shown on screen.",
  },
];

const ON_OUR_LIST: { icon: Icon; title: string; body: string }[] = [
  {
    icon: Smartphone,
    title: "Two-step sign-in",
    body: "A code from your phone on top of your password.",
  },
  {
    icon: FileText,
    title: "Switch off an answer's link",
    body: "Turn off the private link on a Should I be worried? answer or a brief, the way you can with cards today.",
  },
];

const PROVIDERS: { icon: Icon; name: string; role: string; sees: string }[] = [
  {
    icon: Database,
    name: "Supabase",
    role: "Our database, in Oregon, U.S.",
    sees: "Everything you save in the app, encrypted on disk.",
  },
  {
    icon: Server,
    name: "Render",
    role: "Runs the app, in Oregon, U.S.",
    sees: "Requests as they pass through, and short activity logs (which page was asked for, and how long it took). Not what's in your answers or notes.",
  },
  {
    icon: Sparkles,
    name: "Anthropic (Claude)",
    role: "Writes answers, briefs, cards, the Morning Brief ranking and Research assistant replies.",
    sees: "Your question, its sources, and the client notes and practice details you've set up. Anthropic doesn't train its models on this by default.",
  },
  {
    icon: Sparkles,
    name: "OpenAI or Google Gemini",
    role: "Backups for the Research assistant, used only if Anthropic is unavailable.",
    sees: "The same as Anthropic for that conversation.",
  },
  {
    icon: Search,
    name: "Parallel",
    role: "Searches the web, reads the pages behind an answer, and runs Dig deeper.",
    sees: "Search terms and the links you add. For Dig deeper, also the question, the first answer and any client notes on it.",
  },
  {
    icon: Globe,
    name: "Perplexity",
    role: "Web research in Research, and the strategy note in Path Finder.",
    sees: "The research question. For Path Finder, the target office and the names of your contacts on a warm route, with how they're connected.",
  },
  {
    icon: Users,
    name: "People Data Labs",
    role: "Career history when you look up a contact.",
    sees: "The person's name and organization.",
  },
  {
    icon: Mail,
    name: "Resend",
    role: "Sends invites, password resets, bill alerts and card replies.",
    sees: "The recipient's email address and the message.",
  },
  {
    icon: LayoutDashboard,
    name: "Miro",
    role: "Builds the board when you export a contact to Miro.",
    sees: "The contact's name, current position and organization, career history and connections.",
  },
];

export default function Security() {
  const [view, setView] = useState<View>("firm");
  // Always refetch on arrival: portals, cards and invites change elsewhere.
  const query = useQuery<Overview>({
    queryKey: ["/api/security/overview"],
    staleTime: 0,
    refetchOnMount: "always",
    retry: 1,
  });
  const data = query.data;

  const reachable = data ? data.sharing.portalsLive + data.sharing.cardsShared + data.sharing.answerLinks : 0;
  const stats = (
    [
      data ? { label: plural(data.team.members, "person", "people") + " on your team", tone: "primary" } : null,
      data ? { label: plural(data.team.admins, "admin") } : null,
      data ? { label: `${reachable.toLocaleString()} reachable from outside`, testId: "stat-reachable" } : null,
    ] as (HeaderStat | null)[]
  ).filter((x): x is HeaderStat => x !== null);

  return (
    <PageShell>
      <Tabs value={view} onValueChange={(v) => setView(v as View)}>
        <PageHeader
          variant="band"
          icon="security"
          eyebrow="Account"
          title="Security"
          description="What protects your firm's data, and what can be reached from outside your firm right now."
          stats={stats}
          actions={
            data?.team.canManage ? (
              <Button asChild variant="outline">
                <a href="/settings#team" data-testid="button-manage-team">
                  <Users className="mr-2 h-4 w-4" />
                  Manage team
                </a>
              </Button>
            ) : undefined
          }
        >
          <TabsList className="h-auto max-w-full flex-wrap justify-start bg-white/10 p-1" aria-label="Security sections">
            <TabsTrigger value="firm" className={BAND_TAB} data-testid="tab-security-firm">
              Your firm
            </TabsTrigger>
            <TabsTrigger value="protections" className={BAND_TAB} data-testid="tab-security-protections">
              How it's protected
            </TabsTrigger>
            <TabsTrigger value="data" className={BAND_TAB} data-testid="tab-security-data">
              Where your data goes
            </TabsTrigger>
          </TabsList>
        </PageHeader>

        <TabsContent value="firm" className="mt-6">
          {query.isLoading ? (
            <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-72 rounded-xl" />
              ))}
            </div>
          ) : query.isError || !data ? (
            <div className="rounded-xl border bg-card p-8 text-center shadow-sm" data-testid="security-error">
              <p className="font-semibold">Couldn't load your firm's security summary</p>
              <p className="mt-1 text-sm text-muted-foreground">
                The rest of the page still works. Try again in a moment.
              </p>
              <Button variant="outline" className="mt-4" onClick={() => query.refetch()} data-testid="button-retry-security">
                <RefreshCw className="mr-2 h-4 w-4" />
                Try again
              </Button>
            </div>
          ) : (
            <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
              <TeamPanel team={data.team} />
              <SharingPanel sharing={data.sharing} />
              <SessionPanel expiresAt={data.session.expiresAt} />
            </div>
          )}
        </TabsContent>

        <TabsContent value="protections" className="mt-6 space-y-8">
          <section>
            <SectionHeader
              title="What's protecting your data"
              description="In place for every firm, all the time. Nothing to switch on."
            />
            <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {PROTECTIONS.map((p) => (
                <Tile key={p.title} icon={p.icon} title={p.title}>
                  {p.body}
                </Tile>
              ))}
            </div>
          </section>
          <section>
            <SectionHeader title="On our list" description="Protections we're adding next." />
            <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {ON_OUR_LIST.map((p) => (
                <Tile key={p.title} icon={p.icon} title={p.title} muted>
                  {p.body}
                </Tile>
              ))}
            </div>
          </section>
        </TabsContent>

        <TabsContent value="data" className="mt-6 space-y-6">
          <section>
            <SectionHeader
              title="Services that handle your firm's information"
              description="Each one gets only what it needs for its job."
            />
            <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
              <ul className="divide-y">
                {PROVIDERS.map((p) => (
                  <li
                    key={p.name}
                    className="grid gap-x-6 gap-y-1 p-4 sm:p-5 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,1fr)]"
                    data-testid={`provider-${p.name.split(" ")[0].toLowerCase()}`}
                  >
                    <div className="flex items-center gap-3">
                      <IconTile icon={p.icon} />
                      <span className="font-semibold">{p.name}</span>
                    </div>
                    <p className="text-sm text-muted-foreground md:self-center">{p.role}</p>
                    <p className="text-sm md:self-center">
                      <span className="font-medium text-foreground">Sees: </span>
                      <span className="text-muted-foreground">{p.sees}</span>
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
          <div className="flex items-start gap-3 rounded-xl border border-dashed p-4 text-sm text-muted-foreground sm:p-5">
            <Globe className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Public sources such as Congress.gov, LegiScan, the National Weather Service, FEMA, Kalshi and Polymarket
              get general lookups like a bill number or a market. They never receive anything about your firm or your
              clients.
            </p>
          </div>
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}

function IconTile({ icon: I, tone = "primary" }: { icon: Icon; tone?: "primary" | "muted" }) {
  return (
    <span
      className={
        tone === "primary"
          ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          : "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
      }
    >
      <I className="h-[18px] w-[18px]" />
    </span>
  );
}

function Tile({ icon, title, muted, children }: { icon: Icon; title: string; muted?: boolean; children: ReactNode }) {
  return (
    <div
      className={
        muted
          ? "flex items-start gap-3 rounded-xl border border-dashed p-4"
          : "flex items-start gap-3 rounded-xl border bg-card p-4 shadow-sm"
      }
    >
      <IconTile icon={icon} tone={muted ? "muted" : "primary"} />
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 font-semibold leading-tight">
          {!muted && <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden />}
          {title}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}

function Panel({
  icon,
  title,
  description,
  children,
  footer,
  testId,
}: {
  icon: Icon;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
  testId: string;
}) {
  return (
    <section className="flex h-full flex-col rounded-xl border bg-card shadow-sm" data-testid={testId}>
      <div className="flex items-start gap-3 border-b p-5">
        <IconTile icon={icon} />
        <div className="min-w-0">
          <h2 className="text-[17px] font-bold leading-tight tracking-tight">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="flex-1 p-5">{children}</div>
      {footer && <div className="flex flex-wrap gap-2 border-t p-4">{footer}</div>}
    </section>
  );
}

function TeamPanel({ team }: { team: Overview["team"] }) {
  const figures: [number, string][] = [
    [team.members, team.members === 1 ? "person" : "people"],
    [team.admins, team.admins === 1 ? "admin" : "admins"],
    [team.pendingInvites, team.pendingInvites === 1 ? "invite open" : "invites open"],
  ];
  return (
    <Panel
      icon={Users}
      title="Who can get in"
      description="People join your firm only by invitation."
      testId="panel-team"
      footer={
        team.canManage ? (
          <Button asChild variant="outline" size="sm">
            <a href="/settings#team">Manage team</a>
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">To add or remove someone, ask one of your firm's admins.</p>
        )
      }
    >
      <div className="grid grid-cols-3 gap-2">
        {figures.map(([n, label]) => (
          <div key={label} className="rounded-lg bg-muted/60 px-3 py-3 text-center">
            <p className="text-2xl font-bold tabular-nums tracking-tight">{n.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted-foreground">
        Invite links work once and expire in 7 days. Each person belongs to one firm, and the Team page won't let you
        remove your last admin.
      </p>
    </Panel>
  );
}

function SharingPanel({ sharing }: { sharing: Overview["sharing"] }) {
  const rows: { icon: Icon; label: string; value: string; on: boolean; note: string; href: string; link: string }[] = [
    {
      icon: Building2,
      label: "Client portals",
      value:
        sharing.portalsTotal === 0
          ? "None yet"
          : `${sharing.portalsLive.toLocaleString()} of ${sharing.portalsTotal.toLocaleString()} switched on`,
      on: sharing.portalsLive > 0,
      note: "A portal that's switched on is a public page that names your client. Switch one off anytime in Client Portals.",
      href: "/portals",
      link: "Review portals",
    },
    {
      icon: Layers,
      label: "Topic cards",
      value: sharing.cardsShared === 0 ? "None shared" : `${sharing.cardsShared.toLocaleString()} shared`,
      on: sharing.cardsShared > 0,
      note: "Stop sharing any card and its link stops working at once.",
      href: "/cards",
      link: "Review cards",
    },
    {
      icon: FileText,
      label: "Answers and briefs",
      value: sharing.answerLinks === 0 ? "None yet" : `${plural(sharing.answerLinks, "private link")}`,
      on: false,
      note: "Each one has a private link with a long random address, so it opens only for people who have the link. These links can't be switched off yet.",
      href: "/briefs",
      link: "Review answers",
    },
  ];
  return (
    <Panel
      icon={Globe}
      title="Reachable from outside your firm"
      description="Everything someone outside your team could open with the right link."
      testId="panel-sharing"
    >
      <ul className="space-y-4">
        {rows.map((r) => (
          <li key={r.label} className="flex items-start gap-3">
            <r.icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="font-semibold">{r.label}</p>
                <span
                  className={
                    r.on
                      ? "rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary"
                      : "rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
                  }
                >
                  {r.value}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">{r.note}</p>
              <Link href={r.href} className="mt-1 inline-block text-sm font-medium text-primary hover:underline">
                {r.link}
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function SessionPanel({ expiresAt }: { expiresAt: string | null }) {
  const expires = expiresAt ? new Date(expiresAt) : null;
  return (
    <Panel icon={KeyRound} title="Your sign-in" description="How long this browser stays signed in." testId="panel-session">
      {expires && !Number.isNaN(expires.getTime()) ? (
        <div className="rounded-lg bg-muted/60 px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Signed in until</p>
          <p className="mt-0.5 text-lg font-bold tracking-tight" data-testid="text-session-expires">
            {format(expires, "EEEE, MMMM d 'at' h:mm a")}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Sign-ins last a week, then you'll be asked for your password again.</p>
      )}
      <ul className="mt-4 space-y-3 text-sm">
        <li className="flex items-start gap-2.5">
          <LogOut className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span className="text-muted-foreground">
            On a shared computer, sign out from your account menu (top right) when you're done. That ends the sign-in on
            our side, not just in this browser.
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span className="text-muted-foreground">
            Forgot your password? Use "Forgot password" on the sign-in page. The link works once and expires in an hour.
          </span>
        </li>
      </ul>
    </Panel>
  );
}
