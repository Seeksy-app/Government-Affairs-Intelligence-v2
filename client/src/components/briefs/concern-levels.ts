import { Eye, ShieldAlert, ShieldCheck } from "lucide-react";
import type { ConcernLevel } from "@shared/schema";

// The three calm, calibrated answers to "Should I be worried?", with the pill
// and stripe colors used everywhere an answer's bottom line shows (Today, the
// questions list, topic cards). Civic Red is reserved for "Act now".
export const CONCERN_LEVELS: Record<ConcernLevel, { label: string; icon: typeof Eye; pill: string; bar: string }> = {
  low: { label: "Low concern", icon: ShieldCheck, pill: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300", bar: "bg-emerald-500" },
  watch: { label: "Worth watching", icon: Eye, pill: "bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300", bar: "bg-amber-500" },
  act: { label: "Act now", icon: ShieldAlert, pill: "bg-[#A53B39] text-white", bar: "bg-[#A53B39]" },
};

// Strip the [n] citation markers for a short preview.
export function stripCitations(text: string) {
  return text.replace(/\s*\[\d+\](\[\d+\])*/g, "").trim();
}
