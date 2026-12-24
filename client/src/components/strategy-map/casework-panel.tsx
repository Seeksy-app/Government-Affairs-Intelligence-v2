import { useState } from "react";
import { ExternalLink, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Panel } from "@/components/workspace";
import { HOUSE_FINDER, ONE_SEAT, SENATE_FINDER, STATES, agencyFor, stateFromZip, type CaseOffices } from "@shared/casework";
import type { EvidenceRecord } from "@shared/strategy-map";

const PLACES = Object.entries(STATES).sort((a, b) => a[1].localeCompare(b[1]));

/** State or ZIP. The ZIP is turned into a state here and goes no further. */
function PlaceForm({ place, busy, onPlace }: { place: string | null; busy: boolean; onPlace: (state: string) => void }) {
  const [state, setState] = useState(place ?? "");
  const [zip, setZip] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!zip.trim()) return state ? onPlace(state) : setProblem("Choose a state or enter a ZIP code.");
        const hit = stateFromZip(zip);
        if ("problem" in hit) return setProblem(hit.problem);
        setProblem(null);
        setState(hit.state);
        setZip("");
        onPlace(hit.state);
      }}
      data-testid="form-case-place"
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[210px] flex-1">
          <label id="case-state-label" className="mb-1 block text-[13px] font-semibold">State or territory</label>
          <Select value={state} onValueChange={(v) => { setState(v); setZip(""); setProblem(null); }} disabled={busy}>
            <SelectTrigger className="h-11 bg-card text-[15px]" aria-labelledby="case-state-label" data-testid="select-case-state">
              <SelectValue placeholder="Choose a state" />
            </SelectTrigger>
            <SelectContent className="max-h-[320px]">
              {PLACES.map(([code, name]) => (
                <SelectItem key={code} value={code}>{name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <span className="pb-3 text-[13px] text-muted-foreground">or</span>
        <div className="w-[130px]">
          <label htmlFor="case-zip" className="mb-1 block text-[13px] font-semibold">ZIP code</label>
          <Input
            id="case-zip"
            value={zip}
            onChange={(e) => { setZip(e.target.value); setProblem(null); }}
            inputMode="numeric"
            autoComplete="off"
            maxLength={10}
            disabled={busy}
            aria-invalid={!!problem || undefined}
            aria-describedby={problem ? "case-place-problem" : undefined}
            className="h-11 bg-card text-[15px]"
            data-testid="input-case-zip"
          />
        </div>
        <Button type="submit" className="h-11 px-5 text-[14px] max-[760px]:w-full" disabled={busy} data-testid="button-show-offices">
          Show the offices
        </Button>
      </div>
      {problem && (
        <p id="case-place-problem" role="alert" className="mt-2 text-[13px] font-semibold text-destructive" data-testid="text-case-problem">
          {problem}
        </p>
      )}
    </form>
  );
}

function OfficialLink({ r }: { r: EvidenceRecord }) {
  return (
    <a
      href={r.url}
      target="_blank"
      rel="noopener noreferrer"
      className="block rounded-md border bg-card px-3.5 py-3 transition-colors hover:border-[#1c5fa8] dark:hover:border-sky-400"
      data-testid="link-official"
    >
      <span className="block text-[14px] font-bold text-primary">
        {r.title}
        <ExternalLink className="ml-1.5 inline h-3.5 w-3.5" aria-hidden />
        <span className="sr-only"> (opens in a new tab)</span>
      </span>
      <span className="mt-0.5 block text-[12.5px] leading-[18px] text-muted-foreground">
        {r.source}
        {r.detail && ` · ${r.detail}`}
      </span>
    </a>
  );
}

/** Asked before anything is looked up: which offices serve this person? */
export function CaseClarify({
  text,
  place,
  busy,
  onPlace,
  onEdit,
  headingRef,
}: {
  text: string;
  place: string | null;
  busy: boolean;
  onPlace: (state: string) => void;
  onEdit: () => void;
  headingRef: React.Ref<HTMLHeadingElement>;
}) {
  const agency = agencyFor(text);
  return (
    <div className="grid items-start gap-5 min-[1200px]:grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)]" data-testid="panel-case-clarify">
      <Panel className="border-t-[5px] border-t-[#a2431d] px-7 py-6 max-[760px]:px-4">
        <p className="text-[12px] font-bold uppercase tracking-[0.6px] text-[#a2431d] dark:text-orange-300">Help with one person's case</p>
        <h2 ref={headingRef} tabIndex={-1} className="ga-serif scroll-mt-10 mt-1.5 text-[28px] font-semibold leading-[34px] tracking-[-0.5px] !outline-none">
          Where does the person with the case live?
        </h2>
        <p className="mt-2 max-w-[64ch] text-[15px] leading-[23px]">
          A state or ZIP code is enough, and you don't need an introduction. House and Senate offices help the people they represent with federal agencies. They call it casework, and it goes through the person's own offices.
        </p>
        <div className="mt-5">
          <PlaceForm place={place} busy={busy} onPlace={onPlace} />
        </div>
        <p className="mt-5 flex max-w-[70ch] gap-2 text-[13px] leading-[19px] text-muted-foreground" data-testid="text-case-privacy">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>What you typed hasn't been sent or saved. We use only the state. Leave out claim numbers and medical details.</span>
        </p>
        <p className="mt-3 text-[13px] text-muted-foreground">
          Working on policy instead?{" "}
          <button type="button" className="rounded font-semibold text-primary hover:underline" onClick={onEdit} data-testid="button-case-edit">
            Reword your objective
          </button>{" "}
          to name the bill, program or rule.
        </p>
      </Panel>
      <section aria-labelledby="official-heading">
        <h3 id="official-heading" className="text-[16px] font-bold">Or go straight to the official pages</h3>
        <p className="mb-3 mt-0.5 text-[13px] text-muted-foreground">These work for every state.</p>
        <div className="space-y-2.5">
          {[HOUSE_FINDER, SENATE_FINDER, agency.status, agency.help].map((r) => (
            <OfficialLink key={r.url} r={r} />
          ))}
        </div>
      </section>
    </div>
  );
}

/** Above the routes once a state is known: change the place, or pick the House member. */
export function CasePlaceBar({
  offices,
  busy,
  onPlace,
  onMember,
}: {
  offices: CaseOffices;
  busy: boolean;
  onPlace: (state: string) => void;
  onMember: (id: string) => void;
}) {
  const pick = !ONE_SEAT.has(offices.state) && offices.houseMembers.length > 0;
  return (
    <div className="mb-4 flex flex-wrap items-end gap-x-5 gap-y-3 rounded-lg border bg-card px-[18px] py-3.5" data-testid="case-place-bar">
      <div>
        <label id="case-place-label" className="mb-1 block text-[12px] font-semibold text-muted-foreground">The person lives in</label>
        <Select value={offices.state} onValueChange={onPlace} disabled={busy}>
          <SelectTrigger className="h-9 w-[220px] text-[14px] font-semibold" aria-labelledby="case-place-label" data-testid="select-case-place">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-[320px]">
            {PLACES.map(([code, name]) => (
              <SelectItem key={code} value={code}>{name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {pick && (
        <div>
          <label id="case-member-label" className="mb-1 block text-[12px] font-semibold text-muted-foreground">Their House member</label>
          <Select value={offices.house?.id ?? ""} onValueChange={onMember} disabled={busy}>
            <SelectTrigger className="h-9 w-[290px] max-w-full text-[14px] font-semibold" aria-labelledby="case-member-label" data-testid="select-case-member">
              <SelectValue placeholder="Choose after confirming" />
            </SelectTrigger>
            <SelectContent className="max-h-[320px]">
              {offices.houseMembers.map((m) => (
                <SelectItem key={m.id} value={m.id}>{m.district ? `District ${m.district}: ${m.name}` : m.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {pick && (
        <p className="min-w-[240px] flex-1 text-[13px] leading-[18px] text-muted-foreground">
          Not sure of the district?{" "}
          <a href={HOUSE_FINDER.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
            Look it up on House.gov
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          . One ZIP code can sit in two districts, so we don't guess.
        </p>
      )}
    </div>
  );
}
