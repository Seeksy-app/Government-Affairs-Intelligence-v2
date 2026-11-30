import type { ComponentType } from "react";
import {
  Building2,
  Clock,
  Database,
  Globe,
  KeyRound,
  LayoutDashboard,
  Lock,
  Mail,
  MailCheck,
  Search,
  Server,
  Smartphone,
  Sparkles,
  ToggleRight,
  UserCog,
  Users,
} from "lucide-react";

// What protects a firm's data, and where it goes. Shared by the in-app
// Security page and the public Security & Privacy page so the two never
// disagree. Every statement must stay true: if a protection or a provider
// changes, change it here.

export type Icon = ComponentType<{ className?: string }>;

export const PROTECTIONS: { icon: Icon; title: string; body: string }[] = [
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
    body: "New portals start switched off, and you decide when one goes live. Cards stay private until you share them. Any card or answer link can be switched off, and it stops working at once.",
  },
  {
    icon: Server,
    title: "Keys kept out of the app",
    body: "Our keys for data providers are held by our hosting service, never in the app's code, and never shown on screen.",
  },
];

export const ON_OUR_LIST: { icon: Icon; title: string; body: string }[] = [
  {
    icon: Smartphone,
    title: "Two-step sign-in",
    body: "A code from your phone on top of your password.",
  },
];

export const PROVIDERS: { icon: Icon; name: string; role: string; sees: string }[] = [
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

export const PUBLIC_SOURCES_NOTE =
  "Public sources such as Congress.gov, LegiScan, the National Weather Service, FEMA, Kalshi and Polymarket get general lookups like a bill number or a market. They never receive anything about your firm or your clients.";
