// Strategy boards and their cards: one cache shared by the Strategy page and
// the Research assistant, which can add people and answers to a strategy.
import { useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import type { StrategyBoard, StrategyCard } from "@shared/schema";

export const SELECTED_BOARD_KEY = "strategy-selected-board";
const OPEN_BOARD_EVENT = "open-strategy-board";

const boardsKey = ["/api/strategy/boards"];
export const cardsKey = (boardId: string | null) => ["/api/strategy/boards", boardId, "cards"];

async function fetchBoards(): Promise<StrategyBoard[]> {
  const res = await fetch("/api/strategy/boards", { credentials: "include" });
  if (!res.ok) throw new Error(`${res.status}: Failed to fetch boards`);
  return res.json();
}

async function fetchCards(boardId: string): Promise<StrategyCard[]> {
  const res = await fetch(`/api/strategy/boards/${boardId}/cards`, { credentials: "include" });
  if (!res.ok) throw new Error(`${res.status}: Failed to fetch cards`);
  return res.json();
}

export function useBoards() {
  return useQuery<StrategyBoard[]>({ queryKey: boardsKey, queryFn: fetchBoards, staleTime: 10000 });
}

export function useBoardCards(boardId: string | null) {
  return useQuery<StrategyCard[]>({
    queryKey: cardsKey(boardId),
    queryFn: () => fetchCards(boardId!),
    enabled: !!boardId,
    staleTime: 5000,
  });
}

/** The strategy last open on the Strategy page, else the newest one. */
export function currentBoard(boards: StrategyBoard[] | undefined): StrategyBoard | undefined {
  let id: string | null = null;
  try {
    id = localStorage.getItem(SELECTED_BOARD_KEY);
  } catch {
    /* private mode */
  }
  return boards?.find((b) => b.id === id) ?? boards?.[0];
}

/** Make a strategy the current one, and show it if the Strategy page is open. */
export function showBoard(boardId: string) {
  try {
    localStorage.setItem(SELECTED_BOARD_KEY, boardId);
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new CustomEvent(OPEN_BOARD_EVENT, { detail: { boardId } }));
}

export function onShowBoard(handler: (boardId: string) => void) {
  const listener = (e: Event) => handler((e as CustomEvent).detail.boardId);
  window.addEventListener(OPEN_BOARD_EVENT, listener);
  return () => window.removeEventListener(OPEN_BOARD_EVENT, listener);
}

/** What the assistant should know when asked something from the Strategy page. */
export async function strategyContext(): Promise<string> {
  try {
    const boards = await queryClient.fetchQuery({ queryKey: boardsKey, queryFn: fetchBoards, staleTime: 10000 });
    const board = currentBoard(boards);
    if (!board) return "The user is on the Strategy Board page and has no strategy yet.";
    const cards = await queryClient.fetchQuery({
      queryKey: cardsKey(board.id),
      queryFn: () => fetchCards(board.id),
      staleTime: 5000,
    });
    const targets = cards.slice(0, 40).map((c) => {
      const meta = (c.entityMeta ?? {}) as Record<string, string | null>;
      return `- ${[c.entityName, meta.title, meta.office].filter(Boolean).join(", ")} (${c.stage})`;
    });
    return [
      `The user is on the Strategy Board page. Their current strategy is "${board.name}".`,
      board.description?.trim(),
      targets.length ? `Already on it:\n${targets.join("\n")}` : "Nothing is on it yet.",
    ]
      .filter(Boolean)
      .join("\n");
  } catch {
    return "";
  }
}
