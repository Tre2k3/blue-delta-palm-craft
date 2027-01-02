import { useEffect, useRef } from "react";
import type { HudState } from "../core/types";
import type { Game } from "../game";
import type { Ware } from "../play/shops";
import { drawWare } from "../world/shoproom";
import { Sheet } from "./Menus";

function Thing({ w, className }: { w: Ware; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (g) drawWare(g, 320, 400, w);
  }, [w]);
  return <canvas ref={ref} width={320} height={400} role="img" aria-label={w.name} className={className} />;
}

/** What is on the shelf in front of him, near enough to read the labels. */
export function ShelfScreen({ game, hud }: { game: Game; hud: HudState }) {
  const shop = hud.shop;
  const shelf = shop && game.shopping.at.shelves[shop.shelf];
  if (!shelf) return null;
  const n = shop.basket.reduce((a, b) => a + b.n, 0);
  return (
    <Sheet title={shelf.name} sub={`${shop.name} · you have $${hud.dollars}`} onClose={() => game.close()} wide>
      {game.shopping.at.style === "diner" && (
        <div className="mb-3 flex flex-wrap gap-2">
          {game.shopping.at.shelves.map((s, i) => (
            <button key={s.name} data-case={i} className={`sr-btn !px-3 !py-2 text-xs ${i === shop.shelf ? "sr-btn-green" : "sr-btn-ghost"}`} onClick={() => game.shopping.look(i)}>
              {s.name}
            </button>
          ))}
        </div>
      )}
      <div data-shelf className="grid gap-3 sm:grid-cols-3">
        {shelf.wares.map((w) => {
          const have = shop.basket.find((b) => b.id === w.id)?.n ?? 0;
          const served = game.shopping.served(w);
          const owned = game.shopping.owned(w);
          return (
            <div key={w.id} className="flex gap-3 rounded-xl border border-white/10 bg-white/5 p-3 sm:flex-col">
              <Thing w={w} className="h-32 w-auto shrink-0 self-center rounded-lg shadow-[0_10px_24px_rgba(0,0,0,0.5)] sm:h-44" />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-base font-extrabold text-white">{w.name}</span>
                  <span className="text-lg font-black text-[#39ff14]">${w.price}</span>
                </div>
                <p className="mt-1 flex-1 text-sm leading-snug text-white/75">{w.line}</p>
                {owned > 0 && <div className="mt-1 text-xs font-bold text-white/50">You've bought {owned === 1 ? "one" : owned} before</div>}
                <div className="mt-2 flex gap-2">
                  <button data-pick={w.id} className="sr-btn sr-btn-green flex-1 !px-3 !py-2 text-xs" disabled={served && hud.dollars < w.price} onClick={() => game.shopping.pick(w)}>
                    {served ? (hud.dollars < w.price ? "Not enough" : w.donuts ? "Buy & eat" : "Order it") : have ? `In the ${game.shopping.kind}: ${have}` : `Put in ${game.shopping.kind}`}
                  </button>
                  {have > 0 && (
                    <button data-putback={w.id} className="sr-btn sr-btn-ghost !px-3 !py-2 text-xs" onClick={() => game.shopping.putBack(w.id)}>
                      Put back
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {n > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/40 px-4 py-3 text-sm font-bold text-white">
          <span>
            {n} in the {game.shopping.kind} · ${shop.total}
          </span>
          <span className="text-white/60">{game.shopping.at.style === "grocery" ? "See a cashier when you're done, or ring it up yourself" : `Pay ${shop.keeper} at the register when you're done`}</span>
        </div>
      )}
    </Sheet>
  );
}

/** At the register: what is in the basket, and what it comes to. */
export function TillScreen({ game, hud }: { game: Game; hud: HudState }) {
  const shop = hud.shop;
  if (!shop) return null;
  const all = game.shopping.at.shelves.flatMap((s) => s.wares);
  const short = shop.total - hud.dollars;
  return (
    <Sheet title="At the register" sub={`${shop.keeper} at ${shop.name}`} onClose={() => game.close()}>
      <div data-till className="flex flex-col gap-2">
        {shop.basket.map((b) => {
          const w = all.find((x) => x.id === b.id)!;
          return (
            <div key={b.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2.5">
              <Thing w={w} className="h-14 w-auto rounded" />
              <div className="min-w-0 flex-1 text-sm font-extrabold text-white">
                {w.name} {b.n > 1 && <span className="text-white/60">× {b.n}</span>}
              </div>
              <span className="font-black text-white">${w.price * b.n}</span>
              <button className="sr-btn sr-btn-ghost !px-2.5 !py-1.5 text-xs" onClick={() => game.shopping.putBack(b.id)}>
                Put back
              </button>
            </div>
          );
        })}
        {!shop.basket.length && <p className="py-6 text-center text-white/60">Nothing in the basket.</p>}
        <div className="mt-2 flex items-center justify-between text-white">
          <span className="text-sm font-bold text-white/70">You have ${hud.dollars}</span>
          <span className="text-2xl font-black">${shop.total}</span>
        </div>
        <button data-pay className="sr-btn sr-btn-green w-full px-4 py-3" disabled={!shop.basket.length || short > 0} onClick={() => game.shopping.pay()}>
          {short > 0 ? `You're $${short} short` : `Pay $${shop.total}`}
        </button>
        <p className="text-center text-xs text-white/50">Paid in SackDollars, the money you earn in the game.</p>
      </div>
    </Sheet>
  );
}

/** A self-checkout: everything across the glass one at a time, then pay the machine. */
export function ScanScreen({ game, hud }: { game: Game; hud: HudState }) {
  const shop = hud.shop;
  if (!shop) return null;
  const all = game.shopping.at.shelves.flatMap((s) => s.wares);
  const left = shop.basket
    .map((b) => ({ id: b.id, n: b.n - (shop.scanned.find((x) => x.id === b.id)?.n ?? 0) }))
    .filter((b) => b.n > 0);
  const stuck = game.shopping.stuck;
  const short = shop.total - hud.dollars;
  return (
    <Sheet title="Self-checkout" sub={shop.name} onClose={() => game.close()} wide>
      <div data-scan className="grid gap-4 sm:grid-cols-[1.2fr_1fr]">
        <div>
          <div className="mb-2 text-sm font-bold text-white/70">{left.length ? `Scan what's in your ${game.shopping.kind}` : "That's everything"}</div>
          <div className="grid grid-cols-3 gap-2">
            {left.map((b) => {
              const w = all.find((x) => x.id === b.id)!;
              return (
                <button key={b.id} data-scan-item={b.id} disabled={stuck} onClick={() => game.shopping.scan(b.id)} aria-label={`Scan ${w.name}`} className="flex flex-col items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-2 text-center transition hover:border-[#39ff14] hover:bg-white/10 disabled:opacity-40">
                  <Thing w={w} className="h-20 w-auto rounded" />
                  <span className="text-xs font-bold leading-tight text-white">
                    {w.name} {b.n > 1 && <span className="text-white/60">× {b.n}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex flex-col rounded-xl bg-[#f6f4ec] p-3 font-mono text-sm text-[#1a1a1a]">
          <div className="border-b border-dashed border-black/30 pb-2 text-center font-bold uppercase">{shop.name}</div>
          <div className="min-h-24 flex-1 py-2">
            {shop.scanned.map((b) => {
              const w = all.find((x) => x.id === b.id)!;
              return (
                <div key={b.id} className="flex justify-between gap-2">
                  <span>
                    {b.n > 1 ? `${b.n} ` : ""}
                    {w.name}
                  </span>
                  <span>${w.price * b.n}</span>
                </div>
              );
            })}
            {!shop.scanned.length && <p className="text-black/50">Welcome. Scan your first item.</p>}
          </div>
          <div className="flex justify-between border-t border-dashed border-black/30 pt-2 text-lg font-bold">
            <span>Total</span>
            <span>${shop.due}</span>
          </div>
        </div>
      </div>
      {stuck ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#ffc23a] px-4 py-3 text-sm font-extrabold text-black">
          <span>Unexpected item in the bagging area. Help is on the way.</span>
          <button data-scan-help className="rounded-lg bg-black px-3 py-2 text-xs font-extrabold text-white" onClick={() => game.shopping.scan()}>
            They wave you on
          </button>
        </div>
      ) : (
        <button data-pay className="sr-btn sr-btn-green mt-4 w-full px-4 py-3" disabled={left.length > 0 || !shop.basket.length || short > 0} onClick={() => game.shopping.pay()}>
          {left.length ? `${left.reduce((a, b) => a + b.n, 0)} still to scan` : short > 0 ? `You're $${short} short` : `Pay $${shop.total}`}
        </button>
      )}
      <p className="mt-2 text-center text-xs text-white/50">You have ${hud.dollars} in SackDollars, the money you earn in the game.</p>
    </Sheet>
  );
}
