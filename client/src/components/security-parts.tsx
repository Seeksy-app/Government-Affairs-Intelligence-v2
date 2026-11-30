import type { ReactNode } from "react";
import { Globe, ShieldCheck } from "lucide-react";
import {
  PROVIDERS,
  PUBLIC_SOURCES_NOTE,
  type Icon,
} from "@/lib/security-facts";

// Pieces shared by the in-app Security page and the public Security & Privacy page.

export function IconTile({
  icon: I,
  tone = "primary",
}: {
  icon: Icon;
  tone?: "primary" | "muted";
}) {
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

export function Tile({
  icon,
  title,
  muted,
  children,
}: {
  icon: Icon;
  title: string;
  muted?: boolean;
  children: ReactNode;
}) {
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
          {!muted && (
            <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden />
          )}
          {title}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}

export function ProviderList() {
  return (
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
            <p className="text-sm text-muted-foreground md:self-center">
              {p.role}
            </p>
            <p className="text-sm md:self-center">
              <span className="font-medium text-foreground">Sees: </span>
              <span className="text-muted-foreground">{p.sees}</span>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PublicSourcesNote() {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-dashed p-4 text-sm text-muted-foreground sm:p-5">
      <Globe className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{PUBLIC_SOURCES_NOTE}</p>
    </div>
  );
}
