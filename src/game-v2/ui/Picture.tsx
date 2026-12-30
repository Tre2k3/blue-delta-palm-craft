import { ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { HudState } from "../core/types";
import type { FilmHud } from "../core/projector";
import type { Game } from "../game";
import { CHANNELS, FILMS, drawPoster, embedOf, type Film, SNACK, TICKET } from "../play/films";
import { Sheet } from "./Menus";

function Poster({ f }: { f: Film }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (g) drawPoster(g, 300, 450, f);
  }, [f]);
  return <canvas ref={ref} width={300} height={450} className="block w-full rounded-lg" aria-hidden />;
}

const clock = (s: number) => {
  const m = Math.floor(s / 60);
  return `${m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}` : m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};

/** Under the big screen while he watches: what is on, how far in, and the few things to do about it. */
export function FilmBar({ game, film }: { game: Game; film: FilmHud }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);
  const { at, of } = game.show.time;
  const on = film.status === "showing";
  const btn = "sr-chip !px-3 !py-2 !text-[11px] uppercase";
  return (
    <div data-film-bar className="pointer-events-auto absolute inset-x-0 bottom-3 z-20 mx-auto flex w-fit max-w-[96vw] flex-col items-center gap-2 rounded-2xl bg-black/70 px-4 py-2.5">
      <div className="text-center text-sm font-extrabold text-white">
        {film.title} <span className="ml-1 text-xs font-bold text-white/60">{on ? `${clock(at)} / ${clock(of)}` : "The film is on its way…"}</span>
      </div>
      <div className="flex flex-wrap justify-center gap-1.5">
        {on && (
          <>
            <button className={btn} onClick={() => game.show.skip(-30)}>
              Back 30s
            </button>
            <button data-film-pause className={btn} onClick={() => game.show.pause()}>
              {film.paused ? "Play" : "Pause"}
            </button>
            <button className={btn} onClick={() => game.show.skip(30)}>
              Ahead 30s
            </button>
          </>
        )}
        <button className={btn} onClick={() => game.open("cinema")}>
          Pick another
        </button>
        <button data-film-up className={btn} onClick={() => game.leaveSeat()}>
          Get up
        </button>
      </div>
    </div>
  );
}

/** The bill at the picture house: whole films on the big screen, and the free streamers a tab away. */
export function PictureScreen({ game, hud }: { game: Game; hud: HudState }) {
  // Only a film the big screen could not run is shown in here.
  const [film, setFilm] = useState<Film | null>(() => game.show.failed);
  const [gone, setGone] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    void game.show.lookUp().then((j) => live && j && setGone(j.gone));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The picture has the speakers while it is on.
  useEffect(() => {
    game.show.failed = null;
    game.webPlay(!!film);
  }, [film, game]);

  if (film)
    return (
      <Sheet title={film.title} sub={`${film.year} · ${film.who} · ${film.mins} min`} onClose={() => game.close()} wide>
        <div className="relative mx-auto flex items-center justify-center overflow-hidden rounded-xl bg-black" style={{ aspectRatio: "4 / 3", maxHeight: "66vh" }}>
          <iframe data-film src={embedOf(film.id)} title={film.title} allow="autoplay; fullscreen" allowFullScreen className="absolute inset-0 h-full w-full border-0" />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button data-primary className="sr-btn sr-btn-green px-6 py-2.5" onClick={() => setFilm(null)}>
            Pick another
          </button>
          <a className="sr-btn sr-btn-ghost flex items-center gap-2 px-5 py-2.5" href={`https://archive.org/details/${film.id}`} target="_blank" rel="noopener noreferrer">
            Not playing? Open it at the Internet Archive <ExternalLink size={14} />
          </a>
        </div>
      </Sheet>
    );
  return (
    <Sheet title="Now showing" sub={`Every movie $${TICKET}, on the big screen. You have $${hud.dollars}.`} onClose={() => game.close()} wide>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm font-extrabold text-white">Something to go with it?</span>
        {(["popcorn", "drink"] as const).map((k) => {
          const has = hud.snack === k || hud.snack === "both";
          return (
            <button key={k} data-snack={k} className="sr-btn sr-btn-ghost px-4 py-2 disabled:opacity-60" disabled={has || hud.dollars < SNACK} onClick={() => game.buySnack(k)}>
              {has ? (k === "popcorn" ? "Popcorn in hand" : "Drink in hand") : `${k === "popcorn" ? "Popcorn" : "Cold drink"} $${SNACK}`}
            </button>
          );
        })}
      </div>
      <div data-films className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FILMS.filter((f) => !gone.includes(f.id)).map((f) => (
          <button key={f.id} data-film-pick={f.id} disabled={hud.dollars < TICKET && hud.film?.id !== f.id} onClick={() => game.runFilm(f)} className="flex flex-col rounded-xl disabled:opacity-50 border border-white/10 bg-white/5 p-2 text-left hover:border-[#ffd23a]">
            <Poster f={f} />
            <span className="mt-2 text-sm font-extrabold leading-tight text-white">{f.title}</span>
            <span className="text-[11px] font-bold text-[#ffd23a]">
              {f.year} · {f.mins} min{f.note ? ` · ${f.note}` : ""}
            </span>
            <span className="mt-1 text-xs leading-snug text-white/65">{f.line}</span>
            <span className="mt-auto pt-2 text-xs font-extrabold text-[#39ff14]">{hud.film?.id === f.id ? "On now" : hud.dollars < TICKET ? `Need $${TICKET}` : `Ticket $${TICKET}`}</span>
          </button>
        ))}
      </div>
      <div className="sr-label mb-2 mt-5">More to watch, free</div>
      <div className="grid gap-3 sm:grid-cols-2">
        {CHANNELS.map((c) => (
          <a key={c.id} data-channel={c.id} href={c.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3 hover:border-white/40">
            <span className="h-11 w-2 shrink-0 rounded" style={{ background: c.color }} />
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold text-white">{c.name}</span>
              <span className="block text-xs text-white/65">{c.line} Opens in a new tab; your game waits here.</span>
            </span>
            <ExternalLink size={16} className="shrink-0 text-white/60" />
          </a>
        ))}
      </div>
    </Sheet>
  );
}
