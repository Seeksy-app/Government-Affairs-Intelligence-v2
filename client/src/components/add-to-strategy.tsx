import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Check, Loader2, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { friendlyError } from "@/lib/api-errors";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { cardsKey, currentBoard, showBoard, useBoardCards, useBoards } from "@/lib/strategy";
import type { DirectoryStaffer } from "@/components/ai-message-renderer";

const NEW_BOARD = "new";

/** Is this person named in the answer? Middle initials are often dropped. */
function isNamed(answer: string, fullName: string) {
  const words = fullName.split(/\s+/);
  return answer.includes(fullName) || (words.length > 2 && answer.includes(`${words[0]} ${words[words.length - 1]}`));
}

function shortTitle(question: string) {
  const line = question.replace(/\s+/g, " ").trim();
  return line.length > 90 ? `${line.slice(0, 87).trimEnd()}…` : line;
}

/** Under an assistant reply: save the people it found, and the answer itself, to a strategy. */
export function AddToStrategy({
  question,
  answer,
  staffers,
  prominent,
  onView,
  contentLabel,
  contentSource,
}: {
  question: string;
  answer: string;
  staffers: DirectoryStaffer[];
  prominent: boolean;
  onView: () => void;
  /** For things other than an assistant's answer, e.g. a story on Today. */
  contentLabel?: string;
  contentSource?: string;
}) {
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<{ boardId: string; boardName: string } | null>(null);
  const [, setLocation] = useLocation();

  if (added) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 text-sm" role="status" data-testid="text-added-to-strategy">
        <Check className="h-4 w-4 text-[#059669]" aria-hidden />
        <span>Added to {added.boardName}</span>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-primary"
          onClick={() => {
            showBoard(added.boardId);
            setLocation("/strategy?view=pipeline");
            onView();
          }}
          data-testid="button-view-strategy"
        >
          View it
        </Button>
        <Button variant="ghost" size="sm" className="h-7 px-2 text-muted-foreground" onClick={() => { setAdded(null); setOpen(true); }}>
          Add more
        </Button>
      </div>
    );
  }

  if (!open) {
    return (
      <Button
        variant={prominent ? "default" : "outline"}
        size="sm"
        className="h-8"
        onClick={() => setOpen(true)}
        data-testid="button-add-to-your-strategy"
      >
        <Target className="mr-1.5 h-3.5 w-3.5" />
        Add to your strategy
      </Button>
    );
  }

  return (
    <StrategyForm
      question={question}
      answer={answer}
      staffers={staffers}
      contentLabel={contentLabel}
      contentSource={contentSource}
      onCancel={() => setOpen(false)}
      onAdded={(board) => { setOpen(false); setAdded(board); }}
    />
  );
}

function StrategyForm({
  question,
  answer,
  staffers,
  contentLabel = "This answer, saved as a plan",
  contentSource = "From the Research assistant",
  onCancel,
  onAdded,
}: {
  question: string;
  answer: string;
  staffers: DirectoryStaffer[];
  contentLabel?: string;
  contentSource?: string;
  onCancel: () => void;
  onAdded: (board: { boardId: string; boardName: string }) => void;
}) {
  const { data: boards, isError, refetch } = useBoards();
  const [pickedBoard, setPickedBoard] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [includeAnswer, setIncludeAnswer] = useState(true);
  const [title, setTitle] = useState(() => shortTitle(question));
  const [picked, setPicked] = useState<Set<string>>(() => {
    const named = staffers.filter((s) => isNamed(answer, s.fullName));
    return new Set((named.length ? named : staffers.slice(0, 6)).map((s) => s.legistormId));
  });

  const boardId = pickedBoard ?? currentBoard(boards)?.id ?? NEW_BOARD;
  const isNew = boardId === NEW_BOARD;
  const cardsQuery = useBoardCards(isNew ? null : boardId);
  const onBoard = useMemo(() => new Set(cardsQuery.data?.map((c) => c.entityId)), [cardsQuery.data]);

  const people = staffers.filter((s) => picked.has(s.legistormId) && (isNew || !onBoard.has(s.legistormId)));
  const count = people.length + (includeAnswer ? 1 : 0);
  const ready =
    count > 0 &&
    (!includeAnswer || !!title.trim()) &&
    (isNew ? !!newName.trim() : cardsQuery.isSuccess);

  const add = useMutation({
    mutationFn: async () => {
      let id = boardId;
      let name = boards?.find((b) => b.id === boardId)?.name ?? "";
      if (isNew) {
        const board = await (await apiRequest("POST", "/api/strategy/boards", { name: newName.trim(), description: "" })).json();
        id = board.id;
        name = board.name;
        // If a card fails below, "Add" again must reuse this strategy.
        await queryClient.invalidateQueries({ queryKey: ["/api/strategy/boards"], exact: true });
        setPickedBoard(id);
      }
      try {
        for (const s of people) {
          await apiRequest("POST", `/api/strategy/boards/${id}/cards`, {
            entityType: "staffer",
            entityId: s.legistormId,
            entityName: s.fullName,
            entityMeta: { title: s.title, office: s.office, party: s.party, chamber: s.chamber, email: s.email },
            stage: "Identify",
          });
        }
        if (includeAnswer) {
          await apiRequest("POST", `/api/strategy/boards/${id}/cards`, {
            entityType: "plan",
            entityId: `assistant:${Date.now()}`,
            entityName: title.trim(),
            entityMeta: { title: contentSource },
            stage: "Identify",
            notes: answer,
          });
        }
      } finally {
        // Also after a partial failure, so saved people aren't added twice.
        await queryClient.invalidateQueries({ queryKey: cardsKey(id) });
      }
      return { boardId: id, boardName: name };
    },
    onSuccess: onAdded,
  });

  if (isError && !boards) {
    return (
      <div className="rounded-xl border bg-card p-4 text-sm">
        We couldn't load your strategies.{" "}
        <button type="button" className="font-semibold text-primary hover:underline" onClick={() => refetch()}>
          Try again
        </button>
      </div>
    );
  }
  if (!boards) return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Loading your strategies" />;

  return (
    <form
      className="w-full space-y-3 rounded-xl border bg-card p-4 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !add.isPending) add.mutate();
      }}
      data-testid="form-add-to-strategy"
    >
      <p className="text-sm font-semibold">Add to your strategy</p>
      {boards.length > 0 && (
        <Select value={boardId} onValueChange={setPickedBoard} disabled={add.isPending}>
          <SelectTrigger aria-label="Strategy" data-testid="select-strategy">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {boards.map((b) => (
              <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
            ))}
            <SelectItem value={NEW_BOARD}>New strategy…</SelectItem>
          </SelectContent>
        </Select>
      )}
      {isNew && (
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Name your strategy, e.g. Veteran disability claims"
          aria-label="New strategy name"
          disabled={add.isPending}
          data-testid="input-new-strategy-name"
        />
      )}

      {staffers.length > 0 && (
        <fieldset className="space-y-1">
          <legend className="mb-1 text-xs font-medium text-muted-foreground">People</legend>
          {staffers.map((s) => {
            const already = !isNew && onBoard.has(s.legistormId);
            return (
              <label key={s.legistormId} className="flex items-start gap-2.5 py-1 text-sm">
                <Checkbox
                  className="mt-0.5"
                  checked={already || picked.has(s.legistormId)}
                  disabled={already || add.isPending}
                  onCheckedChange={(on) =>
                    setPicked((prev) => {
                      const next = new Set(prev);
                      if (on) next.add(s.legistormId);
                      else next.delete(s.legistormId);
                      return next;
                    })
                  }
                />
                <span className="min-w-0">
                  <span className="font-medium">{s.fullName}</span>
                  <span className="block text-xs text-muted-foreground">
                    {already ? "Already on this strategy" : [s.title, s.office].filter(Boolean).join(", ")}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
      )}

      <div className="space-y-2">
        <label className="flex items-center gap-2.5 text-sm">
          <Checkbox checked={includeAnswer} disabled={add.isPending} onCheckedChange={(on) => setIncludeAnswer(on === true)} />
          <span className="font-medium">{contentLabel}</span>
        </label>
        {includeAnswer && (
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Plan title"
            disabled={add.isPending}
            data-testid="input-plan-title"
          />
        )}
      </div>

      {add.isError && (
        <p className="text-sm text-destructive" role="alert">
          Couldn't add everything: {friendlyError(add.error)}
        </p>
      )}

      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!ready || add.isPending} data-testid="button-confirm-add-to-strategy">
          {add.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          {count > 0 ? `Add ${count} to Identify` : "Add"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={add.isPending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
