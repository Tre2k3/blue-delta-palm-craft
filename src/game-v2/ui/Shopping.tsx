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
                    {served ? "Order it" : have ? `In the basket: ${have}` : "Put in basket"}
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
            {n} in the basket · ${shop.total}
          </span>
          <span className="text-white/60">Pay {shop.keeper} at the register when you're done</span>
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
