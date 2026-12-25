import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark } from "lucide-react";
import { Link } from "wouter";
import type { MediaPerson } from "@shared/media-directory";
import type { Matter } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { mediaDate, useMediaScope } from "@/lib/media";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function SaveMediaReference({ person }: { person: MediaPerson }) {
  const { scope } = useMediaScope();
  return (
    <Picker
      key={JSON.stringify([...scope, person.id])}
      person={person}
      scope={scope}
    />
  );
}
function Picker({ person, scope }: { person: MediaPerson; scope: unknown[] }) {
  const [open, setOpen] = useState(false);
  const sources = [
    ...person.stories.map((s) => ({
      url: s.url,
      label: s.title + " · " + s.outlet + " · " + mediaDate(s.date),
    })),
    ...(person.role
      ? [{ url: person.role.url, label: person.name + " · Official profile" }]
      : []),
  ];
  const [project, setProject] = useState("");
  const [url, setUrl] = useState("");
  const cache = useQueryClient();
  const projects = useQuery<Matter[]>({
    queryKey: ["/api/matters", "media-picker", ...scope],
    enabled: open,
    queryFn: async () => (await apiRequest("GET", "/api/matters")).json(),
    staleTime: 0,
    retry: false,
  });
  const active = projects.data?.filter((m) => m.status === "active") ?? [];
  const selected = active.find((m) => m.id === project);
  const save = useMutation({
    mutationFn: async () =>
      (
        await apiRequest(
          "POST",
          "/api/matters/" +
            encodeURIComponent(project) +
            "/documents/media-reference",
          { personId: person.id, url },
        )
      ).json() as Promise<{ duplicate: boolean }>,
    retry: false,
    onSuccess: () => {
      cache.invalidateQueries({ queryKey: ["/api/matters"] });
    },
  });
  if (!sources.length)
    return <small>No public source available to save.</small>;
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (save.isPending) return;
        if (v) {
          save.reset();
          setProject("");
          setUrl(sources[0].url);
        }
        setOpen(v);
      }}
    >
      <DialogTrigger asChild>
        <button type="button">
          <Bookmark size={15} /> Save to research
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-[min(94vw,32rem)] overflow-y-auto">
        <DialogTitle>Save to research</DialogTitle>
        <DialogDescription>
          Save a public link and its citation to an existing project. No article
          text or images will be copied.
        </DialogDescription>
        {save.data ? (
          <div role="status">
            {save.data.duplicate
              ? "Already in this project."
              : "Reference saved."}{" "}
            <Link
              className="underline"
              href={"/matters/" + encodeURIComponent(project)}
            >
              Open project
            </Link>
          </div>
        ) : (
          <>
            <fieldset className="grid min-w-0 gap-2" disabled={save.isPending}>
              <legend className="mb-2 text-sm font-semibold">Source</legend>
              {sources.map((s) => (
                <label
                  key={s.url}
                  className="flex gap-3 rounded-md border p-3 text-sm"
                >
                  <input
                    type="radio"
                    name="source"
                    className="shrink-0"
                    checked={url === s.url}
                    onChange={() => setUrl(s.url)}
                  />
                  <span className="min-w-0 break-words">{s.label}</span>
                </label>
              ))}
            </fieldset>
            {projects.isPending ? (
              <p role="status">Loading projects…</p>
            ) : projects.isError ? (
              <p role="alert">
                Projects unavailable.{" "}
                <button
                  className="underline"
                  onClick={() => projects.refetch()}
                >
                  Retry
                </button>
              </p>
            ) : !active.length ? (
              <p>
                No active projects.{" "}
                <Link className="underline" href="/matters">
                  Manage research projects
                </Link>
              </p>
            ) : (
              <label className="grid min-w-0 gap-2 text-sm font-semibold">
                Research project
                <select
                  className="w-full min-w-0 rounded-md border bg-background p-2"
                  value={project}
                  disabled={save.isPending}
                  onChange={(e) => setProject(e.target.value)}
                >
                  <option value="">Choose a project</option>
                  {active.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {save.isError && (
              <p role="alert">
                Couldn’t save this reference. Check project access or refresh
                the profile and try again.
              </p>
            )}
            <Button
              disabled={
                !selected ||
                !sources.some((s) => s.url === url) ||
                save.isPending ||
                projects.isError
              }
              onClick={() => save.mutate()}
            >
              {save.isPending ? "Saving…" : "Save reference"}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
