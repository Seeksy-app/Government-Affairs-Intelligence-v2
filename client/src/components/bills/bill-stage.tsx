import type { TrackedBill } from "@shared/schema";
import { isStateBill } from "@shared/bill-label";

// How far a bill has got, read from what we store: LegiScan's status for
// state bills, and the latest action text for federal bills (Congress.gov
// doesn't give us a stage). A best guess for orientation, not a legal
// record; the detail panel has the full history.
export const BILL_STAGES = ["Introduced", "In committee", "Passed one chamber", "Passed both", "Law"] as const;

export type BillStage = {
  /** 1..5, the index into BILL_STAGES plus one. */
  step: number;
  label: string;
  /** Vetoed or failed: progress stopped short. */
  stopped?: "Vetoed" | "Failed";
};

const CURRENT_CONGRESS = 119;

export function billStage(bill: Pick<TrackedBill, "status" | "latestAction" | "jurisdiction" | "congress">): BillStage {
  const status = (bill.status ?? "").toLowerCase();
  const action = (bill.latestAction ?? "").toLowerCase();
  const at = (step: number, stopped?: BillStage["stopped"]): BillStage => ({ step, label: stopped ?? BILL_STAGES[step - 1], stopped });

  if (/veto/.test(status) || /vetoed/.test(action)) return at(4, "Vetoed");
  if (/fail|dead/.test(status)) return at(2, "Failed");

  if (isStateBill(bill)) {
    if (status === "passed" || /chaptered|signed by (the )?governor|effective date|act \d+/.test(action)) return at(5);
    if (status === "enrolled" || /enrolled|sent to (the )?governor/.test(action)) return at(4);
    if (status === "engrossed") return at(3);
    if (/committee|referred|hearing/.test(action)) return at(2);
    return at(1);
  }

  if (/became public law|signed by (the )?president|became private law/.test(action)) return at(5);
  if (/presented to (the )?president|cleared for white house|resolving differences|passed (house|senate) (with|without) amendment.*agreed/.test(action)) return at(4);
  // Passed one chamber, including the steps that only follow passage: the
  // other chamber receiving it, "held at the desk", the reconsider motion.
  if (
    /passed (the )?(house|senate)|agreed to in (the )?(house|senate)|passed\/agreed to|on passage passed|received in the (house|senate)|held at the desk|motion to reconsider laid on the table/.test(action)
  )
    return at(3);
  if (/referred to|committee|subcommittee|hearings? held|markup|reported by|ordered to be reported/.test(action)) return at(2);
  return at(1);
}

/** A federal bill from a Congress that has ended can no longer move. */
export function sessionEnded(bill: Pick<TrackedBill, "jurisdiction" | "congress">): boolean {
  return !isStateBill(bill) && (bill.congress ?? CURRENT_CONGRESS) > 0 && (bill.congress ?? CURRENT_CONGRESS) < CURRENT_CONGRESS;
}

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// Five short segments with the stage name: the eye reads progress at a glance.
export function BillStageBar({ stage, muted = false }: { stage: BillStage; muted?: boolean }) {
  const fill = stage.stopped ? "bg-[#A53B39]" : muted ? "bg-muted-foreground/40" : stage.step === 5 ? "bg-emerald-500" : "bg-primary";
  return (
    <div data-testid="bill-stage">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className={`font-semibold ${stage.stopped ? "text-[#A53B39] dark:text-red-300" : "text-foreground/80"}`}>{stage.label}</span>
        <span className="tabular-nums text-muted-foreground">
          Step {stage.step} of {BILL_STAGES.length}
        </span>
      </div>
      <div className="mt-1.5 grid grid-cols-5 gap-1" aria-hidden>
        {BILL_STAGES.map((name, i) => (
          <span key={name} title={name} className={`h-1.5 rounded-full ${i < stage.step ? fill : "bg-muted"}`} />
        ))}
      </div>
    </div>
  );
}
