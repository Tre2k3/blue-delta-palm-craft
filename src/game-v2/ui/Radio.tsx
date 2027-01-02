import { ExternalLink } from "lucide-react";
import { useEffect } from "react";
import type { HudState } from "../core/types";
import type { Game } from "../game";
import { STATIONS } from "../play/stations";
import { Sheet } from "./Menus";

const SAYS = { music: "Playing", tuning: "Tuning in…", live: "Live now", lost: "Not answering. Try another one." } as const;

/** The dial in the car. */
export function RadioScreen({ game, hud }: { game: Game; hud: HudState }) {
  useEffect(() => {
    void game.radio.lookUp();
  }, [game]);
  const r = hud.radio;
  const row = (id: string | null, name: string, freq: string, line: string) => {
    const on = (r?.id ?? null) === id;
    const off = !!id && !!r?.found && !r.found.includes(id);
    const site = STATIONS.find((s) => s.id === id)?.site;
    const body = (
      <>
        <span className="sr-title w-24 shrink-0 text-xl leading-none" style={{ color: on ? "#39ff14" : "#ffd23a" }}>
          {freq}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold text-white">{name}</span>
          <span className="block text-xs text-white/65">{on && r ? (id ? SAYS[r.status] : "Playing") : off ? "Can't reach their stream today. Opens their site." : line}</span>
        </span>
      </>
    );
    const cls = `flex w-full items-center gap-3 rounded-xl border p-3 text-left ${on ? "border-[#39ff14] bg-[#39ff14]/10" : "border-white/10 bg-white/5 hover:border-white/40"}`;
    return off ? (
      <a key={name} href={site} target="_blank" rel="noopener noreferrer" className={cls}>
        {body}
        <ExternalLink size={16} className="shrink-0 text-white/60" />
      </a>
    ) : (
      <button key={name} data-station={id ?? "game"} className={cls} onClick={() => game.radio.tune(id)}>
        {body}
      </button>
    );
  };
  return (
    <Sheet title="Car radio" sub={r?.found ? "Real Memphis stations, live. They play while you drive." : "Looking for Memphis stations…"} onClose={() => game.close()}>
      <div data-radio className="grid gap-2">
        {row(null, "Sackrow Radio", "THE SACK", "The game's own music")}
        {STATIONS.filter((s) => s.inCar).map((s) => row(s.id, s.name, s.freq, s.line))}
        <div className="sr-label mt-3">These play on their own site</div>
        {STATIONS.filter((s) => !s.inCar).map((s) => (
          <a key={s.id} href={s.site} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3 hover:border-white/40">
            <span className="sr-title w-24 shrink-0 text-xl leading-none text-[#ffd23a]">{s.freq}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold text-white">{s.name}</span>
              <span className="block text-xs text-white/65">{s.line}</span>
            </span>
            <ExternalLink size={16} className="shrink-0 text-white/60" />
          </a>
        ))}
        <button data-primary className="sr-btn sr-btn-green mt-2 py-3" onClick={() => game.close()}>
          Back to the road
        </button>
      </div>
    </Sheet>
  );
}
