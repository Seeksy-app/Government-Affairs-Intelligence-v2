import { useEffect } from "react";
import { Link } from "wouter";
import { ArrowRight, BadgeCheck, Globe, Linkedin, Mail } from "lucide-react";
import { PageHeader, PageShell, SectionHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { GaMark } from "@/components/ga-mark";
import { ON_OUR_LIST, PROTECTIONS } from "@/lib/security-facts";
import { IconTile, ProviderList, PublicSourcesNote, Tile } from "@/components/security-parts";

// Public Security & Privacy page (/security-privacy). The protections and the
// provider list come from lib/security-facts.ts, the same source as the
// in-app Security page, so the two always say the same thing. Every claim
// here must be true today.

const UPDATED = "November 30, 2026";

const AT_A_GLANCE = [
  "Hosted in the U.S. (Oregon)",
  "Encrypted in transit and on disk",
  "Passwords never stored",
  "Every shared link can be switched off",
];

const SUPPORT_EMAIL = "support@governmentaffairs.io";

export default function SecurityPrivacyPage() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-foreground dark:bg-background">
      <header className="border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-20">
          <a href="https://governmentaffairs.io" className="flex items-center gap-2.5" data-testid="link-home">
            <GaMark size={30} />
            <span className="text-[15px] font-semibold tracking-tight">GovernmentAffairs.io</span>
          </a>
          <Button asChild size="sm" variant="outline">
            <Link href="/login" data-testid="button-log-in">
              Log in
            </Link>
          </Button>
        </div>
      </header>

      <PageShell>
        <PageHeader
          variant="band"
          icon="security"
          eyebrow="Security & Privacy"
          title="How we protect your firm's work"
          description="What keeps your clients, notes and answers safe, which services handle them, and what we haven't built yet. Plain language, and true today."
          stats={AT_A_GLANCE.map((label, i) => ({ label, tone: i === 0 ? ("primary" as const) : undefined }))}
        />

        <p className="-mt-2 mb-8 text-sm text-muted-foreground" data-testid="text-updated">
          Last updated {UPDATED}
        </p>

        <div className="space-y-10">
          <section>
            <SectionHeader
              title="How it's protected"
              description="The safeguards every firm gets, with nothing to switch on."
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
            <SectionHeader
              title="Services that handle your firm's information"
              description="Each one gets only what it needs for its job."
            />
            <ProviderList />
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <PublicSourcesNote />
              <div className="flex items-start gap-3 rounded-xl border border-dashed p-4 text-sm text-muted-foreground sm:p-5">
                <Linkedin className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  If you sign in with LinkedIn, LinkedIn sends us your name, email address and photo. We never see your
                  LinkedIn password, read your connections or post for you.
                </p>
              </div>
            </div>
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <div>
              <SectionHeader title="Certifications, honestly" />
              <div className="flex items-start gap-3 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
                <IconTile icon={BadgeCheck} />
                <div className="min-w-0 space-y-2 text-sm text-muted-foreground">
                  <p>
                    The services that run the app and hold its data, Render and Supabase, each publish SOC 2 Type II
                    reports for their platforms.
                  </p>
                  <p>
                    GovernmentAffairs.io hasn't been through its own SOC 2 audit yet. If your firm needs a security
                    questionnaire filled in, email us and we'll answer it.
                  </p>
                </div>
              </div>
            </div>
            <div>
              <SectionHeader title="On our list" description="Protections we're adding next." />
              <div className="grid gap-3">
                {ON_OUR_LIST.map((p) => (
                  <Tile key={p.title} icon={p.icon} title={p.title} muted>
                    {p.body}
                  </Tile>
                ))}
              </div>
            </div>
          </section>

          <section className="ga-band dark relative overflow-clip rounded-xl px-5 py-6 sm:px-7">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#078ACB]/25 blur-3xl"
            />
            <div className="relative flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <Mail className="mt-1 h-5 w-5 shrink-0 text-[#6CC3EE]" />
                <div>
                  <p className="text-lg font-semibold text-white">Questions about security or your data?</p>
                  <p className="text-sm text-white/75">
                    Email{" "}
                    <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-white underline-offset-2 hover:underline">
                      {SUPPORT_EMAIL}
                    </a>
                    . See also our{" "}
                    <Link href="/privacy" className="font-semibold text-white underline-offset-2 hover:underline">
                      Privacy Policy
                    </Link>{" "}
                    and{" "}
                    <Link href="/terms" className="font-semibold text-white underline-offset-2 hover:underline">
                      Terms
                    </Link>
                    .
                  </p>
                </div>
              </div>
              <Button asChild className="bg-white text-[#14253D] hover:bg-white/90">
                <a href={`mailto:${SUPPORT_EMAIL}`} data-testid="button-email-us">
                  Email us
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </a>
              </Button>
            </div>
          </section>

          <p className="flex items-center gap-2 pb-4 text-xs text-muted-foreground">
            <Globe className="h-3.5 w-3.5" />
            Find the path to the people who shape policy.
          </p>
        </div>
      </PageShell>
    </div>
  );
}
