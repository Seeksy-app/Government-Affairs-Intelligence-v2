import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  Camera,
  Check,
  Copy,
  Database,
  ExternalLink,
  Mail,
  Plug,
  RotateCw,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useFirmSetup } from "@/hooks/use-firm-setup";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { friendlyError } from "@/lib/api-errors";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { PageHeader, PageShell, type HeaderStat } from "@/components/page-header";
import { AGENCIES, WEATHER_IMPACT, type FirmOnboarding } from "@shared/onboarding";

interface UserRole {
  isSuperAdmin: boolean;
  clientId?: string;
  clientName?: string;
  role?: string;
  impersonatingClientId?: string;
}

interface MiroStatus {
  connected: boolean;
  hasCredentials: boolean;
  needsAuth?: boolean;
  user?: { name?: string; email?: string };
}

interface FirmInfo {
  client: { name: string; address: string | null; phone: string | null };
}

interface TeamData {
  members: Array<{ userId: string; email: string | null; firstName: string | null; lastName: string | null; role: string; joinedAt: string | null }>;
  invites: Array<{ id: string; email: string; role: string; createdAt: string | null; expiresAt: string; expired: boolean }>;
  canManage: boolean;
  me: string;
}

type SectionId = "profile" | "firm" | "practice" | "team" | "integrations";
type View = "all" | SectionId;

const SECTIONS: Array<{ id: SectionId; label: string; icon: typeof UserRound; firmOnly?: boolean }> = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "firm", label: "Firm", icon: Building2, firmOnly: true },
  { id: "practice", label: "Practice & Today", icon: SlidersHorizontal, firmOnly: true },
  { id: "team", label: "Team", icon: UserPlus },
  { id: "integrations", label: "Integrations", icon: Plug },
];

const BAND_TAB =
  "rounded-md px-3 py-1 text-white/75 hover:text-white data-[state=active]:bg-white data-[state=active]:text-[#14253D] data-[state=active]:shadow-sm";

const roleLabelFor = (role?: UserRole) => (role?.isSuperAdmin ? "Super admin" : role?.role === "admin" ? "Firm admin" : "Member");

// Settings (Nov 2026 redesign). A navy band with the account at a glance and
// a tab per section; "All" shows every card. Links like /settings#team open
// that tab. The right rail is a setup checklist plus the account pages that
// live elsewhere (Security, Sources, Help).
export default function SettingsPage() {
  const { user } = useAuth();
  const roleQuery = useQuery<UserRole>({ queryKey: ["/api/user/role"], enabled: !!user });
  const userRole = roleQuery.data;
  const hasFirm = !!userRole?.clientId || !!userRole?.impersonatingClientId;
  const roleReady = userRole !== undefined || roleQuery.isError;

  const setupQuery = useFirmSetup();
  const teamQuery = useQuery<TeamData>({ queryKey: ["/api/team"], enabled: hasFirm });
  const firmQuery = useQuery<FirmInfo>({ queryKey: ["/api/client/info"], enabled: hasFirm });
  const setup = hasFirm ? setupQuery.data : undefined;
  const team = teamQuery.data;
  const firm = firmQuery.data?.client;

  const sections = SECTIONS.filter((s) => hasFirm || !s.firmOnly);

  // Read the hash and the Miro OAuth result once, before any section's
  // effects tidy the URL.
  const [initial] = useState(() => ({
    hash: window.location.hash.slice(1),
    miro: new URLSearchParams(window.location.search).has("miro"),
  }));
  const [view, setView] = useState<View>(initial.miro ? "integrations" : "all");
  useEffect(() => {
    if (!roleReady) return;
    const ids = sections.map((s) => s.id as string);
    const sync = (hash: string) => {
      if (ids.includes(hash)) setView(hash as SectionId);
    };
    sync(initial.hash);
    const onHash = () => sync(window.location.hash.slice(1));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleReady, hasFirm]);

  const pick = (v: View) => {
    setView(v);
    window.history.replaceState(null, "", v === "all" ? "/settings" : `/settings#${v}`);
  };
  const show = (id: SectionId) => view === "all" || view === id;

  const pending = team?.invites.filter((i) => !i.expired).length ?? 0;
  const stats = ([
    roleReady ? { label: roleLabelFor(userRole), tone: "primary" } : null,
    firm?.name ? { label: firm.name, testId: "stat-firm-name" } : null,
    team ? { label: `${team.members.length} ${team.members.length === 1 ? "person" : "people"} on the team` } : null,
    team && pending ? { label: `${pending} invite${pending === 1 ? "" : "s"} pending` } : null,
    setup ? { label: setup.onboarded ? "Practice set up" : "Practice not set up yet" } : null,
  ] as (HeaderStat | null)[]).filter((x): x is HeaderStat => x !== null);

  return (
    <PageShell>
      <PageHeader
        variant="band"
        icon="access"
        eyebrow="Account"
        title={<span data-testid="text-settings-title">Settings</span>}
        description="Your profile, your firm, your team, and how GovernmentAffairs.io works for you."
        stats={stats}
      >
        <Tabs value={view} onValueChange={(v) => pick(v as View)}>
          <TabsList className="h-auto max-w-full flex-wrap justify-start bg-white/10 p-1">
            <TabsTrigger value="all" className={BAND_TAB} data-testid="tab-settings-all">
              All
            </TabsTrigger>
            {sections.map((s) => (
              <TabsTrigger key={s.id} value={s.id} className={BAND_TAB} data-testid={`tab-settings-${s.id}`}>
                <s.icon className="mr-1.5 h-3.5 w-3.5" />
                {s.id === "team" && !hasFirm ? "Sign-up link" : s.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </PageHeader>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          {show("profile") && <ProfileSection role={userRole} />}
          {hasFirm && show("firm") && <FirmSection role={userRole} />}
          {hasFirm && show("practice") && <PracticeSection />}
          {show("team") && (hasFirm ? <TeamSection /> : <SignupLinkSection />)}
          {show("integrations") && <IntegrationsSection role={userRole} />}
        </div>

        <aside className="space-y-4 xl:sticky xl:top-20">
          {hasFirm && (
            <SetupChecklist
              loading={!setup || !team || !firm}
              items={[
                {
                  label: "Add your name and photo",
                  done: !!user?.firstName && !!user?.profileImageUrl,
                  go: "profile",
                },
                { label: "Add your firm's address and phone", done: !!firm?.address && !!firm?.phone, go: "firm" },
                { label: "Set up your practice", done: !!setup?.onboarded, go: "practice" },
                { label: "Add the clients you represent", done: (setup?.clients.length ?? 0) > 0, href: "/onboarding?step=clients" },
                {
                  label: "Invite a colleague",
                  done: (team?.members.length ?? 0) > 1 || (team?.invites.length ?? 0) > 0,
                  go: "team",
                },
              ]}
              onGo={pick}
            />
          )}
          <MoreAccountCard />
        </aside>
      </div>
    </PageShell>
  );
}

function SetupChecklist({
  items,
  loading,
  onGo,
}: {
  items: Array<{ label: string; done: boolean; go?: SectionId; href?: string }>;
  loading: boolean;
  onGo: (v: View) => void;
}) {
  const done = items.filter((i) => i.done).length;
  const pct = Math.round((done / items.length) * 100);
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm" data-testid="settings-checklist">
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Getting set up</p>
      {loading ? (
        <div className="mt-3 space-y-3">
          <Skeleton className="h-2 w-full rounded-full" />
          {items.map((i) => (
            <Skeleton key={i.label} className="h-5 w-4/5" />
          ))}
        </div>
      ) : (
        <>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-semibold">{done === items.length ? "All set" : `${done} of ${items.length} done`}</p>
            <span className="text-xs font-semibold text-primary">{pct}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
          <ul className="mt-4 space-y-1">
            {items.map((i) => {
              const body = (
                <>
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                      i.done ? "bg-primary text-primary-foreground" : "border-2 border-muted-foreground/30"
                    }`}
                  >
                    {i.done && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                  <span className={`flex-1 ${i.done ? "text-muted-foreground line-through decoration-muted-foreground/40" : "font-medium"}`}>
                    {i.label}
                  </span>
                  {!i.done && <ArrowRight className="h-3.5 w-3.5 text-primary opacity-0 transition-opacity group-hover:opacity-100" />}
                </>
              );
              const cls = "group flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted/60";
              return (
                <li key={i.label}>
                  {i.href ? (
                    <Link href={i.href} className={cls}>
                      {body}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className={cls}
                      onClick={() => {
                        onGo(i.go!);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      {body}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

function MoreAccountCard() {
  const links = [
    { href: "/security", icon: ShieldCheck, title: "Security & privacy", body: "Who can see what, and what each service sees about your firm." },
    { href: "/sources", icon: Database, title: "Sources", body: "Every data source behind your answers, and what's connected." },
    { href: "/kb", icon: BookOpen, title: "Help Center", body: "How-to articles for every part of the app." },
  ];
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <p className="border-b px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">More for your account</p>
      <ul className="divide-y">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="group flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-muted/40">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <l.icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 text-sm font-semibold">
                  {l.title}
                  <ArrowRight className="h-3.5 w-3.5 text-primary opacity-0 transition-opacity group-hover:opacity-100" />
                </span>
                <span className="block text-xs text-muted-foreground">{l.body}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Section({
  id,
  title,
  description,
  icon: SectionIcon,
  children,
  footer,
}: {
  id: string;
  title: string;
  description?: string;
  icon?: typeof UserRound;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 overflow-hidden rounded-xl border bg-card shadow-sm" data-testid={`settings-${id}`}>
      <div className="flex items-start gap-3 border-b px-6 py-4">
        {SectionIcon && (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <SectionIcon className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      <div className="px-6 py-5">{children}</div>
      {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t bg-muted/30 px-6 py-3">{footer}</div>}
    </section>
  );
}

function SectionSkeleton({ id, title, icon, rows = 4 }: { id: string; title: string; icon: typeof UserRound; rows?: number }) {
  return (
    <Section id={id} title={title} icon={icon}>
      <div className="space-y-3" aria-busy="true" aria-label={`Loading ${title}`}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-4">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-6 flex-1" />
          </div>
        ))}
      </div>
    </Section>
  );
}

function SectionError({ id, title, icon, onRetry }: { id: string; title: string; icon: typeof UserRound; onRetry: () => void }) {
  return (
    <Section id={id} title={title} icon={icon}>
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed px-4 py-4">
        <AlertTriangle className="h-5 w-5 shrink-0 text-[#A53B39]" />
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">This section didn't load. Nothing was changed.</p>
        <Button size="sm" variant="outline" onClick={onRetry}>
          <RotateCw className="h-3.5 w-3.5" /> Try again
        </Button>
      </div>
    </Section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      {hint && <span className="ml-1.5 text-xs text-muted-foreground">{hint}</span>}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

function useSaveToast() {
  const { toast } = useToast();
  return {
    ok: (title: string) => toast({ title }),
    fail: (err: Error) => toast({ title: "Couldn't save", description: friendlyError(err), variant: "destructive" }),
  };
}

// Center-crop to a square and shrink to 256px JPEG (~20 KB) so the photo can
// live on the user row; the server re-checks the bytes.
function squarePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const ctx = canvas.getContext("2d");
      if (!ctx || !side) return reject(new Error("unreadable"));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 256, 256);
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("unreadable"));
    };
    img.src = url;
  });
}

function ProfileSection({ role }: { role?: UserRole }) {
  const { user } = useAuth();
  const t = useSaveToast();
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  useEffect(() => {
    setFirst(user?.firstName ?? "");
    setLast(user?.lastName ?? "");
  }, [user?.firstName, user?.lastName]);
  const dirty = first.trim() !== (user?.firstName ?? "") || last.trim() !== (user?.lastName ?? "");

  const save = useMutation({
    mutationFn: async () => apiRequest("PATCH", "/api/me", { firstName: first.trim(), lastName: last.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      t.ok("Profile saved");
    },
    onError: t.fail,
  });

  const photoInput = useRef<HTMLInputElement>(null);
  const photo = useMutation({
    mutationFn: async (image: string | null) => apiRequest("PUT", "/api/me/photo", { image }),
    onSuccess: (_r, image) => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      t.ok(image ? "Photo updated" : "Photo removed");
    },
    onError: t.fail,
  });
  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      photo.mutate(await squarePhoto(file));
    } catch {
      t.fail(new Error("That photo couldn't be read. Try a JPG or PNG."));
    }
  };

  const initials = `${(first || user?.email || "U")[0]}${last[0] ?? ""}`.toUpperCase();

  return (
    <Section
      id="profile"
      title="Profile"
      icon={UserRound}
      description="How you appear to your team."
      footer={
        <>
          {dirty && <span className="mr-auto text-xs text-muted-foreground">Unsaved changes</span>}
          <Button onClick={() => save.mutate()} disabled={!dirty || !first.trim() || save.isPending} data-testid="button-save-profile">
            {save.isPending ? "Saving…" : "Save profile"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6 md:flex-row">
        <div className="flex items-center gap-4 rounded-xl border bg-muted/20 p-4 md:w-64 md:flex-col md:items-start">
          <button
            type="button"
            onClick={() => photoInput.current?.click()}
            disabled={photo.isPending}
            className="group relative rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={user?.profileImageUrl ? "Change your photo" : "Add a photo"}
            data-testid="button-change-photo"
          >
            <Avatar className="h-20 w-20 ring-4 ring-card">
              <AvatarImage src={user?.profileImageUrl || undefined} className="object-cover" />
              <AvatarFallback className="bg-primary/10 text-xl font-semibold text-primary">{initials}</AvatarFallback>
            </Avatar>
            <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-sm transition-transform group-hover:scale-110">
              <Camera className="h-3.5 w-3.5" />
            </span>
          </button>
          <input
            ref={photoInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            className="hidden"
            onChange={(e) => {
              pickPhoto(e.target.files?.[0]);
              e.target.value = "";
            }}
            data-testid="input-photo"
          />
          <div className="min-w-0">
            <p className="truncate font-semibold" data-testid="text-user-name">
              {[user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.email}
            </p>
            <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
              {role?.isSuperAdmin && <Shield className="h-3 w-3" />}
              {roleLabelFor(role)}
            </p>
            <div className="mt-2 flex gap-3 text-xs">
              <button type="button" onClick={() => photoInput.current?.click()} disabled={photo.isPending} className="font-semibold text-primary hover:underline">
                {photo.isPending ? "Saving…" : user?.profileImageUrl ? "Change photo" : "Add photo"}
              </button>
              {user?.profileImageUrl && !photo.isPending && (
                <button type="button" onClick={() => photo.mutate(null)} className="text-muted-foreground hover:text-foreground hover:underline">
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="grid flex-1 content-start gap-4 sm:grid-cols-2">
          <Field label="First name">
            <Input value={first} onChange={(e) => setFirst(e.target.value)} maxLength={80} data-testid="input-first-name" />
          </Field>
          <Field label="Last name">
            <Input value={last} onChange={(e) => setLast(e.target.value)} maxLength={80} data-testid="input-last-name" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Email" hint="used to sign in">
              <div className="flex h-9 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm text-muted-foreground">
                <Mail className="h-4 w-4 shrink-0" />
                <span className="truncate" data-testid="text-user-email">{user?.email}</span>
              </div>
            </Field>
            <p className="mt-2 text-xs text-muted-foreground">
              Need to change your sign-in email? Write to{" "}
              <a href="mailto:support@governmentaffairs.io" className="font-semibold text-primary hover:underline">
                support@governmentaffairs.io
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </Section>
  );
}

function FirmSection({ role }: { role?: UserRole }) {
  const t = useSaveToast();
  const query = useQuery<FirmInfo>({ queryKey: ["/api/client/info"] });
  const { data } = query;
  const canEdit = !!role?.isSuperAdmin || role?.role === "admin";
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  useEffect(() => {
    if (!data?.client) return;
    setName(data.client.name ?? "");
    setAddress(data.client.address ?? "");
    setPhone(data.client.phone ?? "");
  }, [data]);
  const c = data?.client;
  const dirty = !!c && (name.trim() !== c.name || address.trim() !== (c.address ?? "") || phone.trim() !== (c.phone ?? ""));

  const save = useMutation({
    mutationFn: async () => apiRequest("PATCH", "/api/client/info", { name: name.trim(), address: address.trim(), phone: phone.trim() }),
    onSuccess: () => {
      for (const k of ["/api/client/info", "/api/user/role", "/api/onboarding"]) queryClient.invalidateQueries({ queryKey: [k] });
      t.ok("Firm details saved");
    },
    onError: t.fail,
  });

  if (query.isError) return <SectionError id="firm" title="Firm" icon={Building2} onRetry={() => query.refetch()} />;
  if (!c) return <SectionSkeleton id="firm" title="Firm" icon={Building2} rows={3} />;

  return (
    <Section
      id="firm"
      title="Firm"
      icon={Building2}
      description={canEdit ? "Shown on your Today page and client portals." : "Only your firm's admins can change these."}
      footer={
        canEdit ? (
          <>
            {dirty && <span className="mr-auto text-xs text-muted-foreground">Unsaved changes</span>}
            <Button onClick={() => save.mutate()} disabled={!dirty || !name.trim() || save.isPending} data-testid="button-save-firm">
              {save.isPending ? "Saving…" : "Save firm details"}
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Firm name">
            <Input value={name} onChange={(e) => setName(e.target.value)} disabled={!canEdit} maxLength={160} data-testid="input-firm-name" />
          </Field>
        </div>
        <Field label="Address">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} disabled={!canEdit} maxLength={300} placeholder="e.g. 1101 K St NW, Washington, DC" />
        </Field>
        <Field label="Phone">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} disabled={!canEdit} maxLength={40} placeholder="e.g. (202) 555-0100" />
        </Field>
      </div>
    </Section>
  );
}

// The onboarding answers at a glance, with the Today switches inline.
function PracticeSection() {
  const query = useFirmSetup();
  const setup = query.data;
  const t = useSaveToast();
  const save = useMutation({
    mutationFn: async (onboarding: FirmOnboarding) => apiRequest("PUT", "/api/onboarding/firm", { onboarding }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/onboarding"] });
      t.ok("Saved. Today is updated.");
    },
    onError: t.fail,
  });
  if (query.isError) return <SectionError id="practice" title="Practice & Today" icon={SlidersHorizontal} onRetry={() => query.refetch()} />;
  if (!setup) return <SectionSkeleton id="practice" title="Practice & Today" icon={SlidersHorizontal} rows={6} />;
  const p = setup.profile;
  const o = p?.onboarding ?? {};

  const summary: Array<{ label: string; values: string[]; step: string }> = [
    { label: "Policy areas", values: p?.industries ?? [], step: "focus" },
    { label: "Issues you watch", values: p?.watchlistTopics ?? [], step: "focus" },
    { label: "Agencies", values: (p?.relevantAgencies ?? []).map((a) => AGENCIES.find((x) => x.value === a)?.label ?? a), step: "agencies" },
    { label: "Committees", values: p?.relevantCommittees ?? [], step: "agencies" },
    { label: "States", values: p?.states ?? [], step: "states" },
    { label: "Clients", values: setup.clients.map((c) => c.name), step: "clients" },
  ];
  const filled = summary.filter((r) => r.values.length).length;

  const Segmented = <T extends string>({ value, options, onPick, testId, label }: { value?: T; options: Array<{ value: T; label: string }>; onPick: (v: T) => void; testId: string; label: string }) => (
    <div className="inline-flex rounded-lg border bg-muted/40 p-0.5" role="radiogroup" aria-label={label} data-testid={testId}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          disabled={save.isPending}
          onClick={() => value !== opt.value && onPick(opt.value)}
          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
            value === opt.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );

  return (
    <Section
      id="practice"
      title="Practice & Today"
      icon={SlidersHorizontal}
      description={
        setup.onboarded
          ? "What your Today page, news ranking and answers are built from. Change any answer and Today follows."
          : "Not set up yet. It takes about ten minutes, and every answer changes what you see."
      }
      footer={
        <>
          <span className="mr-auto text-xs text-muted-foreground">
            {filled} of {summary.length} filled in
          </span>
          <Button asChild variant="outline">
            <Link href="/onboarding?step=clients">Manage clients</Link>
          </Button>
          <Button asChild>
            <Link href="/onboarding">{setup.onboarded ? "Edit all answers" : "Start setup"}</Link>
          </Button>
        </>
      }
    >
      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
        <dl className="divide-y">
          {summary.map((row) => (
            <div key={row.label} className="flex items-start gap-4 py-2.5 first:pt-0">
              <dt className="w-32 shrink-0 text-sm font-medium">{row.label}</dt>
              <dd className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                {row.values.length ? (
                  row.values.slice(0, 10).map((v) => (
                    <span key={v} className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
                      {v}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-muted-foreground">None yet</span>
                )}
                {row.values.length > 10 && <span className="text-xs text-muted-foreground">+{row.values.length - 10} more</span>}
              </dd>
              <Link
                href={`/onboarding?step=${row.step}`}
                className="shrink-0 text-sm font-semibold text-primary hover:underline"
                aria-label={`Edit ${row.label.toLowerCase()}`}
              >
                {row.values.length ? "Edit" : "Add"}
              </Link>
            </div>
          ))}
        </dl>

        <div className="h-fit space-y-3 rounded-lg border bg-muted/20 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">On your Today page</p>
          <Row label="Weather alerts" hint="Storms, fires and disaster declarations. The D.C. forecast always shows.">
            <Segmented
              label="Weather alerts"
              value={o.weather ?? "often"}
              options={WEATHER_IMPACT.map((w) => ({ value: w.value, label: w.value === "often" ? "Top" : w.value === "sometimes" ? "Lower" : "Off" }))}
              onPick={(weather) => save.mutate({ weather })}
              testId="toggle-weather"
            />
          </Row>
          <Row label="Prediction markets" hint="Kalshi odds on elections and policy outcomes.">
            <Segmented
              label="Prediction markets"
              value={!o.markets || o.markets === "yes" ? "yes" : "no"}
              options={[
                { value: "yes" as const, label: "Show" },
                { value: "no" as const, label: "Hide" },
              ]}
              onPick={(v) => save.mutate({ markets: v === "yes" ? "yes" : "sometimes" })}
              testId="toggle-markets"
            />
          </Row>
          <Row label="Shortcuts" hint="Pin favorite pages under Should I be worried?">
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard">Customize on Today</Link>
            </Button>
          </Row>
        </div>
      </div>
    </Section>
  );
}

const joined = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `Joined ${d.toLocaleDateString("en-US", { month: "short", year: "numeric" })}`;
};

// Teammates and invites. Admins invite by email (a single-use link, 7 days),
// change roles and remove people; everyone else sees who's on the team.
function TeamSection() {
  const t = useSaveToast();
  const query = useQuery<TeamData>({ queryKey: ["/api/team"] });
  const { data } = query;
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [removing, setRemoving] = useState<TeamData["members"][number] | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["/api/team"] });

  const invite = useMutation({
    mutationFn: async () => apiRequest("POST", "/api/team/invites", { email: email.trim(), role }),
    onSuccess: () => {
      t.ok(`Invite sent to ${email.trim()}`);
      setEmail("");
      setRole("member");
      refresh();
    },
    onError: t.fail,
  });
  const act = useMutation({
    mutationFn: async (a: { method: "POST" | "PATCH" | "DELETE"; url: string; body?: unknown; done: string }) => {
      await apiRequest(a.method, a.url, a.body);
      return a.done;
    },
    onSuccess: (done) => {
      t.ok(done);
      refresh();
    },
    onError: t.fail,
  });

  if (query.isError) return <SectionError id="team" title="Team" icon={UserPlus} onRetry={() => query.refetch()} />;
  if (!data) return <SectionSkeleton id="team" title="Team" icon={UserPlus} rows={3} />;
  const name = (m: TeamData["members"][number]) => [m.firstName, m.lastName].filter(Boolean).join(" ") || m.email || "Teammate";
  const admins = data.members.filter((m) => m.role === "admin").length;

  return (
    <Section
      id="team"
      title="Team"
      icon={UserPlus}
      description={
        data.canManage
          ? "Invite colleagues into your firm. They get an email with a link that works once and expires in 7 days."
          : "Everyone at your firm. Ask an admin to invite someone."
      }
    >
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          { n: data.members.length, label: data.members.length === 1 ? "person on the team" : "people on the team" },
          { n: admins, label: admins === 1 ? "admin" : "admins" },
          { n: data.invites.filter((i) => !i.expired).length, label: "invites pending" },
        ].map((s) => (
          <div key={s.label} className="rounded-lg border bg-muted/20 px-4 py-3">
            <p className="text-2xl font-bold tracking-tight">{s.n}</p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      {data.canManage && (
        <form
          className="mb-5 flex flex-wrap items-end gap-2 rounded-lg border border-primary/20 bg-primary/5 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim()) invite.mutate();
          }}
        >
          <div className="min-w-[220px] flex-1">
            <Field label="Invite by email">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@yourfirm.com" className="bg-background" data-testid="input-invite-email" />
            </Field>
          </div>
          <div className="inline-flex rounded-lg border bg-background p-0.5" role="radiogroup" aria-label="Role">
            {(["member", "admin"] as const).map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={role === r}
                onClick={() => setRole(r)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  role === r ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <Button type="submit" disabled={!email.trim() || invite.isPending} data-testid="button-send-invite">
            {invite.isPending ? "Sending…" : "Send invite"}
          </Button>
          <p className="basis-full text-xs text-muted-foreground">
            Admins can invite people, change roles and edit firm details. Members can use everything else.
          </p>
        </form>
      )}

      <ul className="divide-y rounded-lg border" data-testid="team-members">
        {data.members.map((m) => {
          const lastAdmin = m.role === "admin" && admins <= 1;
          return (
            <li key={m.userId} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar className="h-9 w-9">
                <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                  {name(m).split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {name(m)}
                  {m.userId === data.me && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span>}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {[m.email, joined(m.joinedAt)].filter(Boolean).join(" · ")}
                </p>
              </div>
              {data.canManage && !lastAdmin ? (
                <select
                  value={m.role}
                  disabled={act.isPending}
                  onChange={(e) =>
                    act.mutate({ method: "PATCH", url: `/api/team/members/${m.userId}`, body: { role: e.target.value }, done: "Role updated" })
                  }
                  className="h-8 rounded-md border bg-background px-2 text-xs font-semibold"
                  aria-label={`Role for ${name(m)}`}
                >
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              ) : (
                <span
                  className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold capitalize"
                  title={lastAdmin ? "Every firm needs at least one admin." : undefined}
                >
                  {m.role}
                </span>
              )}
              {data.canManage && m.userId !== data.me && !lastAdmin && (
                <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-[#A53B39]" onClick={() => setRemoving(m)}>
                  Remove
                </Button>
              )}
            </li>
          );
        })}
        {data.invites.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 bg-muted/20 px-4 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-dashed">
              <Mail className="h-3.5 w-3.5 text-muted-foreground" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{i.email}</p>
              <p className="text-xs text-muted-foreground">
                {i.expired ? (
                  <span className="font-semibold text-[#A53B39]">Invite expired</span>
                ) : (
                  `Invite pending · expires ${new Date(i.expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                )}{" "}
                · <span className="capitalize">{i.role}</span>
              </p>
            </div>
            {data.canManage && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={act.isPending}
                  onClick={() => act.mutate({ method: "POST", url: `/api/team/invites/${i.id}/resend`, done: `Invite re-sent to ${i.email}` })}
                >
                  Resend
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
                  disabled={act.isPending}
                  onClick={() => act.mutate({ method: "DELETE", url: `/api/team/invites/${i.id}`, done: "Invite canceled" })}
                >
                  Cancel
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
      {data.members.length === 1 && data.invites.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          It's just you for now.{data.canManage ? " Invite a colleague above and they'll share your firm's clients, cards and answers." : ""}
        </p>
      )}
      <div className="mt-6 border-t pt-5">
        <SignupLinkRow />
      </div>

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing ? name(removing) : ""} from your firm?</AlertDialogTitle>
            <AlertDialogDescription>
              They'll lose access right away. What they made stays with your firm. You can invite them again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep them</AlertDialogCancel>
            <AlertDialogAction
              className="bg-[#A53B39] text-white hover:bg-[#A53B39]/90"
              data-testid="button-confirm-remove"
              onClick={() => {
                if (removing) act.mutate({ method: "DELETE", url: `/api/team/members/${removing.userId}`, done: "Removed from your team" });
                setRemoving(null);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}

function SignupLinkRow() {
  const { toast } = useToast();
  const url = `${window.location.origin}/signup`;
  return (
    <div>
      <p className="text-sm font-medium">Sign-up link</p>
      <p className="mb-2 text-sm text-muted-foreground">For someone who wants their own, separate firm account. To add a colleague, invite them instead.</p>
      <div className="flex items-center gap-2">
        <Input readOnly value={url} className="text-sm" data-testid="input-signup-link" />
        <Button
          variant="outline"
          className="shrink-0"
          data-testid="button-copy-signup-link"
          onClick={() =>
            navigator.clipboard
              .writeText(url)
              .then(() => toast({ title: "Link copied" }))
              .catch(() => toast({ title: "Copy failed", description: "Select and copy the link instead.", variant: "destructive" }))
          }
        >
          <Copy className="h-4 w-4" /> Copy
        </Button>
      </div>
    </div>
  );
}

function SignupLinkSection() {
  return (
    <Section id="team" title="Sign-up link" icon={UserPlus}>
      <SignupLinkRow />
    </Section>
  );
}

interface IntegrationStatus {
  congress: boolean;
  legiscan: boolean;
  legistorm: boolean;
  weather: "accuweather" | "nws";
  research: boolean;
  writing: boolean;
  email: boolean;
  miro: boolean;
}

type Tone = "on" | "saved" | "off" | "unknown";
const CHIP: Record<Tone, string> = {
  on: "bg-primary/10 text-primary",
  saved: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  off: "bg-muted text-muted-foreground",
  unknown: "border border-dashed text-muted-foreground",
};
const DOT: Record<Tone, string> = { on: "bg-primary", saved: "bg-amber-500", off: "bg-muted-foreground/50", unknown: "hidden" };

function StateChip({ tone, label }: { tone: Tone; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${CHIP[tone]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOT[tone]}`} aria-hidden />
      {label}
    </span>
  );
}

function IntegrationsSection({ role }: { role?: UserRole }) {
  const { user } = useAuth();
  const [location] = useLocation();
  const { toast } = useToast();
  const statusQuery = useQuery<IntegrationStatus>({ queryKey: ["/api/integrations/status"], enabled: !!user, retry: 1 });
  const status = statusQuery.data;
  const { data: miro } = useQuery<MiroStatus>({ queryKey: ["/api/miro/status"], enabled: !!user });
  const connect = useMutation({
    mutationFn: async () => (await apiRequest("GET", "/api/miro/auth")).json(),
    onSuccess: (d: { authUrl: string }) => {
      window.location.href = d.authUrl;
    },
    onError: (err: Error) => toast({ title: "Couldn't start Miro", description: friendlyError(err), variant: "destructive" }),
  });

  // Result of the Miro OAuth round trip.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const r = params.get("miro");
    if (r === "success") {
      toast({ title: "Miro connected" });
      queryClient.invalidateQueries({ queryKey: ["/api/miro/status"] });
    } else if (r === "error") {
      toast({ title: "Couldn't connect Miro", description: params.get("message") || undefined, variant: "destructive" });
    }
    if (r) window.history.replaceState({}, "", "/settings#integrations");
  }, [location, toast]);

  // Same facts as the Sources page: keyed services show Connected / Not
  // connected, free public sources are always in use, and LegiStorm is our
  // saved copy while the subscription is paused.
  type Src = { name: string; use: string; live: keyof IntegrationStatus | "always" | "saved" };
  const sources: Src[] = [
    { name: "Congress.gov", use: "Federal bills, sponsors, actions and hearings", live: "congress" },
    { name: "LegiScan", use: "Bills in all 50 state legislatures", live: "legiscan" },
    { name: "LegiStorm", use: "About 16,700 congressional staff. Saved copy from March 24, 2026.", live: "saved" },
    { name: "Federal agency newsrooms", use: "Press releases from the agencies you follow, checked through the day", live: "always" },
    { name: "News feeds", use: "Politico, The Hill, Roll Call and more, ranked for your clients", live: "always" },
    {
      name: status?.weather === "accuweather" ? "AccuWeather + National Weather Service" : "National Weather Service",
      use: "D.C. forecast, severe weather, hurricanes, FEMA declarations and OPM status",
      live: "always",
    },
    { name: "Kalshi and Polymarket", use: "Prediction-market odds on Markets", live: "always" },
    { name: "Web research", use: "Finds and cites sources for your questions and Dig deeper", live: "research" },
    { name: "SI writing", use: "Drafts answers, cards and briefs from the sources it finds", live: "writing" },
    { name: "Email", use: "Invites, password resets, bill alerts and client card replies", live: "email" },
  ];
  const stateOf = (s: Src): { tone: Tone; label: string } | null => {
    if (s.live === "saved") return { tone: "saved", label: "Saved copy" };
    if (s.live === "always") return { tone: "on", label: "In use" };
    if (statusQuery.isError) return { tone: "unknown", label: "Status unavailable" };
    if (!status) return null;
    return status[s.live] ? { tone: "on", label: "Connected" } : { tone: "off", label: "Not connected" };
  };

  const miroConfigured = !!miro?.hasCredentials || !!status?.miro;
  return (
    <Section
      id="integrations"
      title="Integrations"
      icon={Plug}
      description="The data behind your dashboard, and tools you can connect."
      footer={
        <>
          <Link href="/security" className="mr-auto text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline">
            What each service sees →
          </Link>
          <Link href="/sources" className="text-sm font-semibold text-primary hover:underline">
            See every source and how it's used →
          </Link>
        </>
      }
    >
      <div className="grid gap-x-8 gap-y-6 2xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Data sources</p>
          <div className="divide-y">
            {sources.map((src) => {
              const st = stateOf(src);
              return (
                <Row key={src.name} label={src.name} hint={src.use}>
                  {st ? <StateChip tone={st.tone} label={st.label} /> : <Skeleton className="h-6 w-24 rounded-full" />}
                </Row>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Your tools</p>
          <div className="divide-y rounded-lg border px-4 py-3">
            <Row
              label="Miro"
              hint={
                miro?.connected
                  ? `Connected${miro.user?.name ? ` as ${miro.user.name}` : ""}. Draw staff and influence maps from Strategy.`
                  : miroConfigured
                    ? "Draw staff and influence maps on a Miro board from Strategy."
                    : role?.isSuperAdmin
                      ? "Needs a Miro app: add MIRO_CLIENT_ID and MIRO_CLIENT_SECRET on Render to turn this on."
                      : "Draw staff and influence maps on a Miro board. Coming soon."
              }
            >
              {miro?.connected ? (
                <StateChip tone="on" label="Connected" />
              ) : miroConfigured ? (
                <Button size="sm" onClick={() => connect.mutate()} disabled={connect.isPending} data-testid="button-connect-miro">
                  {connect.isPending ? "Connecting…" : "Connect"} <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <StateChip tone="off" label="Coming soon" />
              )}
            </Row>
            <Row label="Need another connection?" hint="Calendar, CRM or a data source you already pay for. Tell us what you use.">
              <Button size="sm" variant="outline" asChild>
                <a href="mailto:support@governmentaffairs.io?subject=Integration%20request" target="_blank" rel="noopener noreferrer">
                  <Mail className="h-3.5 w-3.5" /> Ask us
                </a>
              </Button>
            </Row>
          </div>
        </div>
      </div>
    </Section>
  );
}
