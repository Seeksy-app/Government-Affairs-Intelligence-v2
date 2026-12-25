import { ExternalLink, Phone } from "lucide-react";
import { Panel } from "@/components/workspace";
import { formatEvidenceDate, type OfficeContact, type OfficeList } from "@shared/strategy-map";
import { HOUSE_RULES_URL, SENATE_RULES_URL } from "@shared/topic-committees";

const LINK = "inline-flex min-h-[36px] items-center gap-1.5 rounded text-[13.5px] font-semibold text-primary hover:underline";

function Out({ href, children, label }: { href: string; children: React.ReactNode; label?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>
      {children}
      {label && <span className="sr-only"> for {label}</span>}
      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function Office({ office }: { office: OfficeContact }) {
  return (
    <li className="flex flex-col rounded-md border bg-card px-4 py-3.5" data-testid={`office-${office.id}`}>
      <h3 className="text-[15.5px] font-bold leading-5 tracking-[-0.2px]">{office.name}</h3>
      <p className="mt-1 text-[13px] leading-[18px]">{office.role}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4">
        {office.phone && (
          <a href={`tel:+1${office.phone.replace(/\D/g, "")}`} className={LINK} aria-label={`Call ${office.name}, ${office.phone}`}>
            <Phone className="h-3.5 w-3.5" aria-hidden /> {office.phone}
          </a>
        )}
        {office.contactPage && <Out href={office.contactPage} label={office.name}>Contact page</Out>}
        {office.website && <Out href={office.website} label={office.name}>Website</Out>}
      </div>
      <ul className="mt-auto space-y-0.5 pt-2.5 text-[12px] leading-[17px] text-muted-foreground" aria-label={`Sources for ${office.name}`}>
        {office.sources.map((s) => {
          const when = formatEvidenceDate(s.date);
          return (
            <li key={s.title}>
              {s.title}:{" "}
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
                {s.source}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              {when && `, ${s.dateLabel.toLowerCase()} ${when}`}
            </li>
          );
        })}
      </ul>
    </li>
  );
}

/** The answer to "who do I contact?": public offices, each with a role, a way to reach it and its sources. */
export function OfficeContacts({ list }: { list: OfficeList }) {
  return (
    <Panel className="mb-4 px-[18px] py-4" testId="panel-offices">
      <h2 className="text-[17px] font-bold tracking-[-0.2px]">Offices to contact</h2>
      <p className="mt-1 max-w-[100ch] text-[13px] leading-[19px] text-muted-foreground" data-testid="offices-basis">
        {list.basis} Listed for their public role, not their views. No staff are named: ask the office who covers the issue.
      </p>
      {list.offices.length > 0 && (
        <ul className="mt-3 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr))]">
          {list.offices.map((o) => (
            <Office key={o.id} office={o} />
          ))}
        </ul>
      )}
      {list.committees.length > 0 && (
        <div className="mt-3 text-[13px]" data-testid="office-committees">
          <p className="font-semibold">Committees that cover this</p>
          <ul className="flex flex-wrap items-center gap-x-6">
            {list.committees.map((c) => (
              <li key={c.name} className="flex flex-wrap items-center gap-x-2">
                <Out href={c.site}>{c.name}</Out>
                {c.phone && (
                  <a href={`tel:+1${c.phone.replace(/\D/g, "")}`} className={LINK} aria-label={`Call the ${c.name}, ${c.phone}`}>
                    {c.phone}
                  </a>
                )}
              </li>
            ))}
          </ul>
          <p className="text-[12px] text-muted-foreground">
            Matched to your topic by keyword, using{" "}
            <a className="underline underline-offset-2" href={HOUSE_RULES_URL} target="_blank" rel="noopener noreferrer">House Rule X</a> and{" "}
            <a className="underline underline-offset-2" href={SENATE_RULES_URL} target="_blank" rel="noopener noreferrer">Senate Rule XXV</a>.
          </p>
        </div>
      )}
      {list.notes.map((n) => (
        <p key={n} className="mt-2 max-w-[100ch] text-[12.5px] leading-[18px] text-muted-foreground" data-testid="offices-note">{n}</p>
      ))}
    </Panel>
  );
}
