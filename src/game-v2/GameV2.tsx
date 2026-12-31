import { useEffect, useRef, useState } from "react";
import type { HudState } from "./core/types";
import type { Game } from "./game";
import { prelude } from "./net/prelude";
import { initStore } from "./play/store";
import { Hud } from "./ui/Hud";

export function GameV2() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [error, setError] = useState("");
  const [bare, setBare] = useState(false);
  // The loading picture: up, on its way out, or gone.
  const [cover, setCover] = useState<"up" | "going" | "gone">("up");

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let dead = false;
    let stop = () => {};
    const params = new URLSearchParams(window.location.search);
    if (params.get("cityview")) {
      setBare(true);
      void import("./dev/cityview").then(({ startCityView }) => {
        if (!dead && canvas.current) stop = startCityView(canvas.current);
      });
    } else {
      initStore();
      // A device tied to an account gets the account's newest progress while the game itself is loading.
      // Every sign in the city is lettered once, as it is built: have the lettering in first.
      const lettering = Promise.race([
        Promise.all(['400 40px "Bebas Neue"', '700 20px "DM Sans"', '400 40px "Yellowtail"'].map((f) => document.fonts.load(f))),
        new Promise((done) => setTimeout(done, 2500)),
      ]).catch(() => null);
      void Promise.all([import("./game"), prelude(), lettering])
        .then(([{ Game }]) => {
          if (dead || !canvas.current) return;
          const g = new Game(canvas.current, (h) => setHud(h));
          stop = () => g.dispose();
          setGame(g);
          g.push();
        })
        .catch((e: unknown) => setError(e instanceof Error ? e.message : "The game could not start."));
    }
    return () => {
      dead = true;
      stop();
    };
  }, []);

  // It stays until the opening can be flown without a stop, or for as long as anybody should wait.
  useEffect(() => {
    if (!game) return;
    game.covered = true;
    const since = performance.now();
    let gone: ReturnType<typeof setTimeout> | undefined;
    const look = setInterval(() => {
      if (!game.openingReady && performance.now() - since < 3000) return;
      clearInterval(look);
      game.covered = false;
      setCover("going");
      gone = setTimeout(() => setCover("gone"), 800);
    }, 50);
    return () => {
      clearInterval(look);
      clearTimeout(gone);
    };
  }, [game]);

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#071018]">
      <canvas ref={canvas} className="relative block h-full w-full" />
      {game && hud && <Hud game={game} hud={hud} />}
      {cover !== "gone" && !error && !bare && (
        <div data-loading className={`${game ? "pointer-events-none " : ""}${cover === "going" ? "opacity-0 " : ""}absolute inset-0 z-[60] transition-opacity duration-700 flex flex-col items-center justify-center gap-4 bg-[#050608]`} style={{ backgroundImage: "linear-gradient(180deg, rgba(5,6,8,0.55), rgba(5,6,8,0.9)), url(/game/opening-title.webp)", backgroundSize: "cover", backgroundPosition: "center" }}>
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/15 border-t-[#39ff14]" />
          <div className="text-sm font-extrabold uppercase tracking-[0.3em] text-white/80">Loading Memphis</div>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#050608] p-6 text-center">
          <div>
            <div className="text-lg font-extrabold text-white">Memphis could not load on this device.</div>
            <div className="mt-2 text-sm text-white/60">{error}</div>
            <button className="mt-4 rounded-lg bg-[#39ff14] px-5 py-2 font-extrabold text-black" onClick={() => window.location.reload()}>
              Try again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
