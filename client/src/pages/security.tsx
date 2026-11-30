import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  Building2,
  FileText,
  Globe,
  KeyRound,
  Layers,
  LogOut,
  RefreshCw,
  Users,
} from "lucide-react";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ON_OUR_LIST, PROTECTIONS, type Icon } from "@/lib/security-facts";
import { IconTile, ProviderList, PublicSourcesNote, Tile } from "@/components/security-parts";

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
            <ProviderList />
          </section>
          <PublicSourcesNote />
        </TabsContent>
      </Tabs>
    </PageShell>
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
      value: sharing.answerLinks === 0 ? "None on" : `${plural(sharing.answerLinks, "private link")} on`,
      on: false,
      note: "Each one has a private link with a long random address, so it opens only for people who have it. Switch one off from Share link on the answer.",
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
