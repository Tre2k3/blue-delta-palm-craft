import { Minus, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { INFO, read, voices, type Block } from "./block";
import type { PlanScene } from "./scene";

/** The 3D street with its five lots named underneath. The names are buttons, so it works without touching the picture. */
export function Street({ block, lot, onLot, tag }: { block: Block; lot: number | null; onLot?: (i: number) => void; tag?: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<PlanScene | null>(null);
  const [fault, setFault] = useState(false);
  const pick = useRef(onLot);
  pick.current = onLot;

  useEffect(() => {
    let gone = false;
    const letters = Promise.race([Promise.all(['400 40px "Bebas Neue"', '700 20px "DM Sans"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 1500))]).catch(() => null);
    void Promise.all([import("./scene"), letters])
      .then(([{ theStreet }]) => {
        if (gone || !frame.current) return;
        const made = theStreet();
        made.canvas.className = "absolute inset-0 h-full w-full cursor-grab touch-pan-y active:cursor-grabbing";
        made.hang(frame.current);
        made.onPick = (i) => pick.current?.(i);
        (window as unknown as { __PLAN__?: PlanScene }).__PLAN__ = made;
        setScene(made);
      })
      .catch(() => setFault(true));
    return () => {
      gone = true;
    };
  }, []);

  const folk = useMemo(() => voices(block), [block]);
  useEffect(() => scene?.show(block), [scene, block]);
  useEffect(() => scene?.neighbours(folk), [scene, folk]);
  useEffect(() => scene?.pick(lot), [scene, lot]);

  const r = read(block);
  const words = `A street with five lots: ${block.lots.map((u, i) => `lot ${i + 1}, ${INFO[u].name.toLowerCase()}`).join("; ")}. ${r.homes} homes, ${r.jobs} jobs.`;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#bcd6e4]">
        <div ref={frame} role="img" aria-label={words} className="absolute inset-0" />
        {!scene && <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm font-semibold text-[#23404f]">{fault ? "The 3D view cannot run here. Everything else still works: use the lot buttons below." : "Building the street…"}</div>}
        {tag && <div className="absolute left-3 top-3 rounded-md bg-[#14202a]/85 px-3 py-1.5 text-sm font-semibold text-white">{tag}</div>}
        {scene && (
          <div className="absolute right-3 top-3 flex flex-col overflow-hidden rounded-md bg-[#fffaf0] text-[#14202a] shadow">
            <button aria-label="Move closer" className="grid h-10 w-10 place-items-center hover:bg-[#efe5cf]" onClick={() => scene.setZoom(scene.near * 0.82)}>
              <Plus className="h-5 w-5" />
            </button>
            <button aria-label="Move back" className="grid h-10 w-10 place-items-center border-t border-[#d9ccb0] hover:bg-[#efe5cf]" onClick={() => scene.setZoom(scene.near * 1.22)}>
              <Minus className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>
      {onLot && (
        <div className="grid grid-cols-5 gap-px bg-[#0c151c]" role="group" aria-label="The five lots">
          {block.lots.map((u, i) => (
            <button key={i} data-lot={i} aria-pressed={lot === i} onClick={() => onLot(i)} className={`min-h-14 px-1 py-2 text-center text-[12px] leading-tight sm:text-sm ${lot === i ? "bg-[#ffb21a] font-bold text-[#14202a]" : "bg-[#1c2c38] text-[#f4ecd8] hover:bg-[#2a4050]"}`}>
              <span className="block text-[11px] opacity-80">Lot {i + 1}</span>
              {u === "mixed" ? "Shops and homes" : INFO[u].name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
