import { useState, useSyncExternalStore } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const choices = [
  "Capitol",
  "White House",
  "Lincoln Memorial",
  "Washington Monument",
  "Willard Hotel",
  "None",
] as const;
type Scene = (typeof choices)[number];
const storageKey = (id: string) => "ga:landmark:" + id;
function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener("ga-appearance", refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener("ga-appearance", refresh);
  };
}
function useScene(id: string) {
  return useSyncExternalStore(subscribe, (): Scene => {
    try {
      const value = id && localStorage.getItem(storageKey(id));
      return choices.find((c) => c === value) ?? "Capitol";
    } catch {
      return "Capitol";
    }
  });
}
function row(
  count: number,
  x: number,
  y: number,
  step: number,
  width: number,
  height: number,
) {
  return Array.from({ length: count }, (_, i) => (
    <rect key={i} x={x + i * step} y={y} width={width} height={height} />
  ));
}
function Dome() {
  return (
    <g fill="currentColor">
      <path d="M98 9h4v12h4v9h-12v-9h4zM91 32h18v9H91zM60 88Q64 49 91 43H109Q137 49 140 88ZM56 91h88v5H56zM53 123h94v5H53z" />
      {row(11, 59, 98, 7.8, 4, 23)}
      <path
        fill="none"
        stroke="#0a1927"
        strokeWidth="2"
        d="M93 45Q77 60 74 88M97 45Q90 60 91 88M103 45Q110 60 109 88M107 45Q123 60 126 88"
      />
      <path d="M14 142h172v6H14zM47 140l53-12 53 12zM9 181h182v5H9zM3 189h194v4H3z" />
      {row(17, 19, 150, 9.8, 5, 29)}
    </g>
  );
}
export function CapitolMark() {
  return (
    <svg
      aria-hidden
      className="size-8 max-[1100px]:size-7 shrink-0 text-[#f3d58b]"
      viewBox="0 0 200 200"
    >
      <Dome />
    </svg>
  );
}
const photos = {
  Capitol: {
    file: "/landmarks/capitol.jpg",
    author: "USCapitol",
    license: "Public domain",
    url: "https://commons.wikimedia.org/wiki/File:Capitol_Dome_at_Night_(8470822427).jpg",
    terms:
      "https://commons.wikimedia.org/wiki/File:Capitol_Dome_at_Night_(8470822427).jpg",
  },
  "White House": {
    file: "/landmarks/white-house.jpg",
    author: "Cezary Piwowarczyk",
    license: "CC BY-SA 4.0",
    url: "https://commons.wikimedia.org/wiki/File:White_House_Washington.JPG",
    terms: "https://creativecommons.org/licenses/by-sa/4.0/",
  },
  "Lincoln Memorial": {
    file: "/landmarks/lincoln.jpg",
    author: "Martin Falbisoner",
    license: "CC BY-SA 3.0",
    url: "https://commons.wikimedia.org/wiki/File:Lincoln_Memorial_east_side.JPG",
    terms: "https://creativecommons.org/licenses/by-sa/3.0/",
  },
  "Washington Monument": {
    file: "/landmarks/monument.jpg",
    author: "Greyfiveys",
    license: "CC BY-SA 4.0",
    url: "https://commons.wikimedia.org/wiki/File:Washington_Monument_2022.jpg",
    terms: "https://creativecommons.org/licenses/by-sa/4.0/",
  },
  "Willard Hotel": {
    file: "/landmarks/willard.jpg",
    author: "Tony Hisgett",
    license: "CC BY 2.0",
    url: "https://commons.wikimedia.org/wiki/File:The_Willard_Washington_(27728663921).jpg",
    terms: "https://creativecommons.org/licenses/by/2.0/",
  },
};

function Artwork({ scene }: { scene: Scene }) {
  if (scene === "None") return null;
  const dome = scene === "Capitol";
  return (
    <div
      aria-hidden
      className="h-full w-full bg-cover bg-center"
      style={{
        backgroundImage:
          "linear-gradient(180deg,rgba(9,25,39,.7),rgba(13,39,65,.22) 60%,rgba(5,18,31,.48)),url(" +
          photos[scene].file +
          ")",
        backgroundPosition:
          dome || scene === "Washington Monument" ? "center top" : "center",
        backgroundColor: dome ? "#18334d" : "#375470",
        backgroundBlendMode: dome ? "normal, screen" : "normal, luminosity",
      }}
    />
  );
}

export function SidebarFoot({ id }: { id: string }) {
  const scene = useScene(id);
  return scene === "None" ? null : (
    <div
      data-landmark={scene}
      className="pointer-events-none -mx-3.5 -mb-4 h-[min(23vh,208px)] [@media(min-height:960px)]:h-[290px] shrink-0 [mask-image:linear-gradient(transparent,black_42%)] max-[760px]:hidden"
    >
      <Artwork scene={scene} />
    </div>
  );
}
export function Appearance({ id, close }: { id: string; close: () => void }) {
  const current = useScene(id);
  const [selected, select] = useState(current);
  const [error, setError] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-auto">
        <DialogTitle>Appearance</DialogTitle>
        <DialogDescription>
          Choose the landmark at the bottom of the expanded sidebar. Saved for
          your account on this browser only.
        </DialogDescription>
        <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <legend className="sr-only">Sidebar landmark</legend>
          {choices.map((c) => (
            <label
              key={c}
              className={
                "cursor-pointer overflow-hidden rounded-lg border-2 focus-within:ring-2 focus-within:ring-ring " +
                (selected === c ? "border-primary" : "border-transparent")
              }
            >
              <div className="flex h-24 justify-center bg-[#091927]">
                <div className="w-24">
                  <Artwork scene={c} />
                </div>
              </div>
              <div className="flex items-center gap-2 bg-muted p-2 text-sm">
                <input
                  type="radio"
                  name="landmark"
                  checked={selected === c}
                  onChange={() => select(c)}
                />
                {c}
              </div>
            </label>
          ))}
        </fieldset>
        <details className="text-xs leading-relaxed text-muted-foreground">
          <summary className="cursor-pointer">Photo credits</summary>
          {Object.entries(photos).map(([name, p]) => (
            <p key={name}>
              <a
                href={p.url}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                {name}
              </a>{" "}
              · {p.author} ·{" "}
              <a
                href={p.terms}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                {p.license}
              </a>
            </p>
          ))}
          Wikimedia Commons · Resized, cropped and toned under the same terms.
        </details>
        {error && (
          <p role="alert">
            Browser storage is unavailable. Your preference was not saved.
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              try {
                localStorage.setItem(storageKey(id), selected);
                window.dispatchEvent(new Event("ga-appearance"));
                close();
              } catch {
                setError(true);
              }
            }}
          >
            Save appearance
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
