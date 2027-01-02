import { useEffect, useRef } from "react";
import type { MarkerCard } from "../core/types";
import type { Game } from "../game";
import { seal } from "../world/markers";

/** A marker held up close, in the same dress it wears on the street, to be read at his own pace. */
export function MarkerView({ m, game }: { m: MarkerCard; game: Game }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const naacp = m.kind === "naacp";
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    g.clearRect(0, 0, c.width, c.height);
    seal(g, c.width / 2, c.height / 2, c.width / 2 - 2);
  }, [naacp]);
  const look = naacp
    ? { background: "#f3f2ec", color: "#15171c", borderColor: "#1b1d22", fontFamily: "Arial, Helvetica, sans-serif" }
    : m.kind === "cast"
      ? { background: "#1c3a2c", color: "#f2dc9c", borderColor: "#d8b45a", fontFamily: 'Georgia, "Times New Roman", serif' }
      : { background: "#f7f1e2", color: "#2a2a26", borderColor: m.tint, fontFamily: 'Georgia, "Times New Roman", serif' };
  return (
    <div className="pointer-events-none absolute inset-0 z-[46] flex items-center justify-center px-3 pb-24 pt-14 [@media(max-height:520px)]:pb-3 [@media(max-height:520px)]:pt-2">
      <div
        data-marker={m.id}
        role="dialog"
        aria-label={m.title}
        className="sr-pop pointer-events-auto relative flex max-h-full w-[min(94vw,640px)] flex-col overflow-y-auto rounded-[14px] border-[6px] px-5 py-5 text-center shadow-[0_18px_50px_rgba(0,0,0,0.7)] sm:px-8 sm:py-6"
        style={look}
      >
        {naacp && (
          <canvas
            ref={ref}
            width={256}
            height={256}
            aria-label="The seal of the NAACP"
            className="mx-auto mb-2 h-20 w-20 shrink-0 sm:h-24 sm:w-24 [@media(max-height:520px)]:h-12 [@media(max-height:520px)]:w-12"
          />
        )}
        <h2 className="mb-2 text-balance text-xl font-extrabold uppercase leading-tight sm:text-[27px]">{m.title}</h2>
        <p className={`text-[14px] leading-relaxed sm:text-[16.5px] ${naacp ? "font-semibold" : "font-medium"}`}>{m.text}</p>
        {m.foot && <p className="mt-3 text-[10px] font-bold uppercase tracking-wide opacity-80 sm:text-xs">{m.foot}</p>}
        <button data-marker-close className="mx-auto mt-4 shrink-0 rounded-full border-2 border-current px-6 py-2 text-sm font-bold" onClick={() => game.closeMarker()}>
          Done reading
        </button>
      </div>
    </div>
  );
}
