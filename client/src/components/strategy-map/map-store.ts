import { useCallback, useSyncExternalStore } from "react";
import { friendlyError } from "@/lib/api-errors";
import { apiRequest } from "@/lib/queryClient";
import { caseworkMap, type CaseOffices } from "@shared/casework";
import { routeEvidence, type MapIntent, type StrategyMap } from "@shared/strategy-map";
import type { Selection } from "./route-diagram";

// Where the Map keeps its work. It used to live in the page, so leaving
// Strategy, even for a moment, wiped the objective and dropped any answer still
// on its way. Here it outlives the page: a slow answer lands wherever the reader
// is. One entry per person and firm, all of it dropped when an admin switches
// firms. Memory only: nothing is written to the browser, the address or the
// server, and a full reload clears it.

export const OWN = "own";

export type StrategyMapState = {
  objective: string;
  scope: string;
  map: StrategyMap | null;
  selected: Selection;
  /** The objective, when it reads as one person's case. It is never sent. */
  caseText: string | null;
  place: string | null;
  offices: CaseOffices | null;
  /** The House member and kind of goal last asked for, so trying again repeats that and not an older one. */
  memberId: string | null;
  intent: MapIntent | null;
  pending: { what: "map" | "offices"; since: number } | null;
  /** Why there is no answer. `again` is false when trying again can't help. */
  problem: { text: string; again: boolean } | null;
  /** Goes up when an answer or a problem arrives, so the page can move focus once. */
  arrived: number;
};

const EMPTY: StrategyMapState = {
  objective: "",
  scope: OWN,
  map: null,
  selected: { kind: "route", route: "A", nodeId: null },
  caseText: null,
  place: null,
  offices: null,
  memberId: null,
  intent: null,
  pending: null,
  problem: null,
  arrived: 0,
};

const states = new Map<string, StrategyMapState>();
const latest = new Map<string, number>();
const listeners = new Set<() => void>();
let runs = 0;

const read = (key: string) => states.get(key) ?? EMPTY;
const patch = (key: string, next: Partial<StrategyMapState>) => {
  states.set(key, { ...read(key), ...next });
  listeners.forEach((l) => l());
};

/** Drops every objective and answer, including any still on its way. */
export function forgetMaps() {
  latest.clear();
  states.clear();
  listeners.forEach((l) => l());
}

/** One entry per person and firm. "none" when the person has no firm. */
export const mapKey = (userId: string | undefined, firmId: string | undefined) => `${userId ?? "?"}:${firmId ?? "none"}`;
const firmOf = (key: string) => {
  const firm = key.slice(key.lastIndexOf(":") + 1);
  return firm === "none" ? null : firm;
};

/** The server waits up to 20 seconds for the member list, 20 for the sources, and at most 8 more for saved news. Past this, say so. */
const GIVE_UP_MS = 60_000;

function explain(error: unknown): { text: string; again: boolean } {
  const e = error instanceof Error ? error : new Error(String(error));
  const status = Number(e.message.match(/^(\d{3}):/)?.[1] ?? 0);
  if (e.message === "slow") return { text: "The official sources are taking longer than usual, so we stopped waiting.", again: true };
  if (status === 401) return { text: "Your sign-in has ended. Sign in again in another tab, then try again here.", again: true };
  if (status === 0) return { text: "The connection dropped before an answer came back.", again: true };
  if (status >= 500 && !/\{[\s\S]*\}\s*$/.test(e.message)) return { text: "The service didn't answer just now.", again: true };
  return { text: friendlyError(e), again: status >= 500 || status === 429 };
}

async function run<T>(key: string, what: "map" | "offices", ask: () => Promise<T>, land: (answer: T) => Partial<StrategyMapState>) {
  const id = ++runs;
  latest.set(key, id);
  patch(key, { pending: { what, since: Date.now() }, problem: null });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let next: Partial<StrategyMapState>;
  try {
    const answer = await Promise.race([
      ask(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("slow")), GIVE_UP_MS);
      }),
    ]);
    next = land(answer);
  } catch (e) {
    next = { problem: explain(e) };
  } finally {
    clearTimeout(timer);
  }
  // Stopped, or replaced by a newer request: an older answer never lands.
  if (latest.get(key) !== id) return;
  patch(key, { ...next, pending: null, arrived: read(key).arrived + 1 });
}

/** Open where there is something to read: the first route with evidence. */
const firstRoute = (map: StrategyMap): Selection => ({
  kind: "route",
  route: (map.routes.find((r) => routeEvidence(r).length > 0) ?? map.routes[0]).id,
  nodeId: null,
});

export function useStrategyMap(key: string) {
  const state = useSyncExternalStore(
    useCallback((l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    }, []),
    () => read(key),
  );
  const set = useCallback((next: Partial<StrategyMapState>) => patch(key, next), [key]);

  const mapObjective = useCallback(
    (objective: string, intent?: MapIntent) => {
      const { scope } = read(key);
      patch(key, { caseText: null, offices: null, place: null, memberId: null, intent: intent ?? null });
      void run<StrategyMap>(
        key,
        "map",
        async () => (await apiRequest("POST", "/api/strategy/map", { objective, intent, firmClientId: scope === OWN ? null : scope, pageFirm: firmOf(key) })).json(),
        (map) => ({ map, selected: firstRoute(map) }),
      );
    },
    [key],
  );

  /** Sends the state, and a chosen House member's public ID. Nothing else. */
  const findOffices = useCallback(
    (place: string, memberId: string | null, workspaceName: string) => {
      patch(key, { place, memberId });
      void run<CaseOffices>(
        key,
        "offices",
        async () => (await apiRequest("POST", "/api/strategy/casework-offices", { state: place, memberId })).json(),
        (offices) => {
          const { caseText, scope } = read(key);
          const map = caseworkMap({ objective: caseText ?? "", offices, workspace: { name: workspaceName, firmClientId: scope === OWN ? null : scope } });
          return { offices, map, selected: firstRoute(map) };
        },
      );
    },
    [key],
  );

  const stop = useCallback(() => {
    latest.delete(key);
    patch(key, { pending: null });
  }, [key]);

  const clear = useCallback(() => {
    latest.delete(key);
    patch(key, { ...EMPTY, scope: read(key).scope, arrived: read(key).arrived });
  }, [key]);

  return { state, set, mapObjective, findOffices, stop, clear };
}
