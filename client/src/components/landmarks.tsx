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
// Original architectural silhouettes. Both the mark and the larger engraving use this dome.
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
function Artwork({ scene }: { scene: Scene }) {
  if (scene === "None") return null;
  return (
    <svg
      viewBox="0 0 200 200"
      aria-hidden
      className="block h-full w-full text-[#91aaba]"
      preserveAspectRatio="xMidYMax slice"
    >
      <circle cx="134" cy="122" r="88" fill="#20394c" />
      <g fill="currentColor">
        {scene === "Capitol" && (
          <g transform="translate(-40 7) scale(1.43)">
            <Dome />
            <g fill="#edbc76">{row(11, 59, 114, 7.8, 2, 7)}</g>
          </g>
        )}
        {scene === "Washington Monument" && (
          <>
            <path d="M99 17l-8 21-6 139h29l-7-139Z" />
            <path fill="#506e81" d="M99 17l8 21 7 139h-12L99 40Z" />
            <path fill="#577487" d="M0 179h200v21H0z" />
            <path d="M87 182h26l-6 18H93z" />
          </>
        )}
        {scene === "Lincoln Memorial" && (
          <>
            <path d="M28 79h144v12H28zM19 94h162v12H19zM25 109h150v4H25zM26 165h148l24 26H2z" />
            {row(12, 29, 115, 12.5, 6, 48)}
            <path
              stroke="#355066"
              strokeWidth="2"
              d="M20 171h160M15 177h170M10 183h180"
            />
          </>
        )}
        {scene === "White House" && (
          <>
            <path d="M100 45v40M100 46h22v10h-22" stroke="currentColor" />
            <path d="M13 99h174v80H13zM8 95h184v3H8zM25 89h150v4H25z" />
            <g fill="#152e42">
              {row(15, 18, 111, 11.2, 6, 15)}
              {row(15, 18, 139, 11.2, 6, 24)}
              <path d="M59 98l41-21 41 21v81H59z" />
            </g>
            <path d="M56 98l44-23 44 23zM58 101h84v5H58zM62 169h76l14 14H48z" />
            {row(6, 63, 108, 14, 5, 61)}
          </>
        )}
        {scene === "Willard Hotel" && (
          <>
            <path d="M0 86l65-29 135 36v99H0z" />
            <path fill="#577789" d="M0 86l65-29v135H0z" />
            <path d="M34 80l6-29 24-21 24 21 6 30z" />
            <path
              stroke="#162f43"
              strokeWidth="4"
              fill="none"
              d="M0 90l65-27 135 35M0 98l65-27 135 35M0 156l65-8 135 12"
            />
            {Array.from({ length: 15 }, (_, i) => (
              <g
                key={i}
                fill={i % 5 === 0 ? "#ffe2a0" : "#183447"}
                transform={
                  "translate(" +
                  (5 + i * 13) +
                  " " +
                  (82 + Math.abs(i - 5) * 3) +
                  ")"
                }
              >
                {row(1, 0, 0, 0, 6, 8)}
                {row(1, 0, 13, 0, 6, 8)}
                {row(1, 0, 26, 0, 6, 8)}
                {row(1, 0, 39, 0, 6, 8)}
              </g>
            ))}
            <g fill="#193448">{row(13, 4, 164, 15, 9, 24)}</g>
          </>
        )}
      </g>
      <path
        fill="#04101d"
        d="M0 140q12-15 19 7 20-6 17 14 20-8 25 20l24 8 58-4q3-20 19-13-1-19 15-16 7-24 23-15v59H0z"
      />
    </svg>
  );
}
export function SidebarFoot({ id }: { id: string }) {
  const scene = useScene(id);
  return scene === "None" ? null : (
    <div
      data-landmark={scene}
      className="pointer-events-none -mx-3.5 -mb-4 h-[min(23vh,208px)] shrink-0 opacity-80 [mask-image:linear-gradient(transparent,black_65%)] max-[760px]:hidden"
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
