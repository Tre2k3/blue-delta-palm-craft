import { useEffect, useRef, useState, type ReactNode } from "react";
import type { HudState } from "../core/types";
import type { Game } from "../game";
import { CLOTHS, FIRST_DESIGN, INKS, MAX_DESIGNS, drawDesign, whenArtArrives, type Design } from "../play/design";
import { Sheet } from "./Menus";

const KINDS = [["tee", "Tee"], ["hoodie", "Hoodie"], ["cap", "Cap"]] as const;
const ARTS = [["script", "Logo"], ["sack", "Moneybag"], ["crown", "Crown"], ["901", "901"], ["none", "Just words"]] as const;
const NAMES: Record<string, string> = {
  "#1f9e4a": "Green", "#111113": "Black", "#f0ece2": "Bone", "#a3261c": "Red", "#e0b33a": "Gold", "#1d3f8f": "Blue", "#7a4ab8": "Purple", "#e58bb0": "Pink", "#8a8d92": "Grey", "#6b4a2c": "Brown",
  "#f5f0e1": "Cream", "#39ff14": "Neon green", "#d8262e": "Red", "#5ac8ff": "Sky", "#ff5ad1": "Hot pink", "#ff8a1e": "Orange",
};

function Piece({ d, size, className }: { d: Design; size: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => {
      const g = ref.current?.getContext("2d");
      if (g) drawDesign(g, size, d);
    };
    draw();
    return whenArtArrives(draw);
  }, [d, size]);
  return <canvas ref={ref} width={size} height={size} className={className} aria-label={`${d.kind}: ${d.art} ${d.text}`} />;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mb-3">
      <div className="sr-label mb-1.5">{label}</div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

/** The custom lab: cloth, print, words, and off the press it comes. */
export function LabScreen({ game, hud }: { game: Game; hud: HudState }) {
  const [d, setD] = useState<Design>(() => hud.designs[0] ?? FIRST_DESIGN);
  const [at, setAt] = useState(hud.designs.length ? 0 : -1);
  const set = (p: Partial<Design>) => setD((v) => ({ ...v, ...p }));
  const pick = (on: boolean) => `sr-btn !px-3 !py-2 !text-xs ${on ? "sr-btn-green" : "sr-btn-ghost"}`;
  const swatch = (c: string, on: boolean, f: () => void) => (
    <button key={c} onClick={f} title={NAMES[c]} aria-label={NAMES[c]} aria-pressed={on} className={`h-9 w-9 rounded-full border-2 ${on ? "border-white ring-2 ring-[#39ff14]" : "border-white/25"}`} style={{ background: c }} />
  );
  const picture = () => {
    const c = document.createElement("canvas");
    c.width = c.height = 1200;
    const g = c.getContext("2d")!;
    const p = document.createElement("canvas");
    p.width = p.height = 1100;
    drawDesign(p.getContext("2d")!, 1100, d);
    g.fillStyle = "#e9e4d6";
    g.fillRect(0, 0, 1200, 1200);
    g.drawImage(p, 50, 30);
    g.fillStyle = "#111113";
    g.font = `900 38px Impact, "Arial Black", sans-serif`;
    g.textAlign = "center";
    g.fillText("MADE IN THE SACKRELIGIOUS CUSTOM LAB", 600, 1160);
    const a = document.createElement("a");
    a.download = `sackreligious-custom-${d.kind}.png`;
    a.href = c.toDataURL("image/png");
    a.click();
  };
  return (
    <Sheet title="Custom Lab" sub="Pick the cloth, the print and the words. What you make goes up in the shop." onClose={() => game.close()} wide>
      <div data-lab className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <div className="rounded-xl bg-[#d9d4c6] p-2" style={{ backgroundImage: "radial-gradient(circle at 50% 35%, #f3efe4, #bdb7a6)" }}>
            <Piece d={d} size={640} className="mx-auto block max-h-[46vh] w-auto max-w-full [@media(max-height:520px)]:max-h-[52vh]" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button data-primary className="sr-btn sr-btn-green flex-1 py-3" onClick={() => { game.saveDesign(d); setAt(0); }}>
              Print it
            </button>
            {at >= 0 && (
              <button className="sr-btn sr-btn-ghost px-4 py-3" onClick={() => { game.saveDesign(d, at); setAt(0); }}>
                Print over
              </button>
            )}
            <button className="sr-btn sr-btn-ghost px-4 py-3" onClick={picture}>
              Save picture
            </button>
          </div>
        </div>
        <div>
          <Row label="Piece">
            {KINDS.map(([k, n]) => <button key={k} className={pick(d.kind === k)} onClick={() => set({ kind: k })}>{n}</button>)}
          </Row>
          <Row label="Cloth">{CLOTHS.map((c) => swatch(c, d.base === c, () => set({ base: c })))}</Row>
          <Row label="Print">
            {ARTS.map(([k, n]) => <button key={k} className={pick(d.art === k)} onClick={() => set({ art: k })}>{n}</button>)}
          </Row>
          <Row label="Ink">{INKS.map((c) => swatch(c, d.ink === c, () => set({ ink: c })))}</Row>
          <div className="mb-3 grid grid-cols-2 gap-3">
            <label>
              <span className="sr-label mb-1.5 block">Your words</span>
              <input value={d.text} maxLength={16} placeholder="Up to 16 letters" onChange={(e) => set({ text: e.target.value })} className="w-full rounded-lg border border-white/20 bg-black/50 px-3 py-2 font-bold text-white outline-none focus:border-[#39ff14]" />
            </label>
            <label>
              <span className="sr-label mb-1.5 block">Print size</span>
              <input type="range" min={0.6} max={1.3} step={0.05} value={d.size} onChange={(e) => set({ size: Number(e.target.value) })} className="mt-2.5 w-full accent-[#39ff14]" />
            </label>
          </div>
          {hud.designs.length > 0 && (
            <Row label={`Your pieces (${hud.designs.length} of ${MAX_DESIGNS})`}>
              {hud.designs.map((p, i) => (
                <div key={i} className="relative">
                  <button aria-label={`Open piece ${i + 1}`} onClick={() => { setD(p); setAt(i); }} className={`rounded-lg border-2 bg-[#d9d4c6] ${at === i ? "border-[#39ff14]" : "border-transparent"}`}>
                    <Piece d={p} size={160} className="h-16 w-16" />
                  </button>
                  <button aria-label={`Throw out piece ${i + 1}`} onClick={() => { game.dropDesign(i); setAt(-1); }} className="absolute -right-1.5 -top-1.5 h-6 w-6 rounded-full bg-black text-xs font-black text-white ring-1 ring-white/40">
                    ×
                  </button>
                </div>
              ))}
            </Row>
          )}
          <p className="text-xs leading-snug text-white/55">These are for the game and your own pictures. For real clothes, see K at the counter.</p>
        </div>
      </div>
    </Sheet>
  );
}
