import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { friendlyError } from "@/lib/api-errors";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { cardsKey, currentBoard, showBoard, useBoardCards, useBoards } from "@/lib/strategy";
import { routeEvidence, routeKey, routeNotes, type MapRoute, type StrategyMap } from "@shared/strategy-map";

const NEW_BOARD = "new";

/** The only place the map writes anything, and only when "Confirm" is clicked. */
export function SaveRouteDialog({ map, route, onClose }: { map: StrategyMap; route: MapRoute; onClose: () => void }) {
  const { toast } = useToast();
  const { data: boards, isError, refetch } = useBoards();
  const [picked, setPicked] = useState<string | null>(null);
  const [newName, setNewName] = useState("");

  const boardId = picked ?? currentBoard(boards)?.id ?? NEW_BOARD;
  const isNew = boardId === NEW_BOARD;
  const cards = useBoardCards(boards && !isNew ? boardId : null);
  const key = routeKey(map, route);
  const already = !isNew && !!cards.data?.some((c) => c.entityId === key);
  const ready = !!boards && (isNew ? !!newName.trim() : cards.isSuccess && !already);

  const save = useMutation({
    mutationFn: async () => {
      let id = boardId;
      let name = boards?.find((b) => b.id === boardId)?.name ?? "";
      if (isNew) {
        const board = await (await apiRequest("POST", "/api/strategy/boards", { name: newName.trim(), description: "" })).json();
        id = board.id;
        name = board.name;
        // If the card fails below, "Confirm" again must reuse this strategy.
        await queryClient.invalidateQueries({ queryKey: ["/api/strategy/boards"], exact: true });
        setPicked(id);
      }
      try {
        await apiRequest("POST", `/api/strategy/boards/${id}/cards`, {
          entityType: "plan",
          entityId: key,
          entityName: `${route.name}: ${map.objective}`.slice(0, 160),
          entityMeta: { title: "From Strategy Map", office: map.workspace.firmClientId ? `For ${map.workspace.name}` : map.workspace.name },
          stage: "Identify",
          notes: routeNotes(map, route),
        });
      } finally {
        // After a failure too: the card may have been saved and only the reply lost.
        await queryClient.invalidateQueries({ queryKey: cardsKey(id) });
      }
      return { id, name };
    },
    onSuccess: ({ id, name }) => {
      toast({ title: `Route ${route.id} saved to ${name}`, description: "It's in the Identify column, with its sources and open questions in the notes." });
      onClose();
      showBoard(id);
    },
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto" data-testid="dialog-save-route">
        <DialogHeader>
          <DialogTitle>Save this route to your pipeline?</DialogTitle>
          <DialogDescription>Nothing is saved until you confirm, and no one is contacted.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready && !save.isPending) save.mutate();
          }}
        >
          <dl className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm" data-testid="save-route-summary">
            <div>
              <dt className="text-xs font-semibold text-muted-foreground">Route</dt>
              <dd className="font-semibold">{route.id}. {route.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-muted-foreground">Objective</dt>
              <dd className="break-words">{map.objective}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-muted-foreground">Working for</dt>
              <dd>{map.workspace.name}{map.workspace.firmClientId ? " (your client)" : " (your own office)"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-muted-foreground">Goes in the notes</dt>
              <dd>
                {routeEvidence(route).length} source {routeEvidence(route).length === 1 ? "record" : "records"} with dates, what isn't confirmed, and the next action
              </dd>
            </div>
          </dl>

          {isError && !boards ? (
            <p className="text-sm" role="alert">
              We couldn't load your strategies.{" "}
              <button type="button" className="font-semibold text-primary hover:underline" onClick={() => refetch()}>
                Try again
              </button>
            </p>
          ) : !boards ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Loading your strategies" />
          ) : (
            <div className="space-y-2">
              <p className="text-sm font-medium">Strategy</p>
              {boards.length > 0 && (
                <Select value={boardId} onValueChange={setPicked} disabled={save.isPending}>
                  <SelectTrigger aria-label="Strategy" data-testid="select-route-strategy">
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
                  maxLength={120}
                  disabled={save.isPending}
                  data-testid="input-route-strategy-name"
                />
              )}
              {already && <p className="text-sm text-muted-foreground" role="status">This route is already on that strategy.</p>}
              {cards.isError && (
                <p className="text-sm" role="alert">
                  We couldn't check that strategy.{" "}
                  <button type="button" className="font-semibold text-primary hover:underline" onClick={() => cards.refetch()}>
                    Try again
                  </button>
                </p>
              )}
            </div>
          )}

          {save.isError && (
            <p className="text-sm text-destructive" role="alert">
              Couldn't save the route: {friendlyError(save.error)}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!ready || save.isPending} data-testid="button-confirm-save-route">
              {save.isPending && <Loader2 className="animate-spin" />}
              Confirm and save
            </Button>
            <Button type="button" variant="ghost" onClick={onClose} disabled={save.isPending} data-testid="button-cancel-save-route">
              Cancel
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
