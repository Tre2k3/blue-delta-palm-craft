import { MarkerView } from "./Marker";
import { TinyyLive } from "./TinyyLive";
import { Party } from "./Party";
import { Photo } from "./Photo";
import { TableScreen } from "./Tables";
import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import type { Action, Nav } from "../core/input";
import type { HudState, Live, Reveal } from "../core/types";
import { formatClock } from "../core/util";
import type { Game } from "../game";
import { Arcade } from "./Arcade";
import { Album, CourtMenu, CrewScreen, FoodMenu, Garage, MapScreen, Pause, Prizes, ResultsCard, Shop, Title, VideoScreen, Wardrobe } from "./Menus";
import { LabScreen } from "./Lab";
import { FilmBar, PictureScreen } from "./Picture";
import { HeadsetBar } from "./Headset";
import { ScanScreen, ShelfScreen, TillScreen } from "./Shopping";
import { RadioScreen } from "./Radio";
import { AccountScreen } from "./Account";
import { PartnersScreen } from "./Partners";
import { FirstPersonView, Loadout } from "./LaserView";
import { JookLane } from "./Jook";
import { drawMap } from "./map";
import "./ui.css";

function useLive(game: Game, fn: (l: Live) => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      ref.current(game.live);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [game]);
}

const PHASE_LABEL = { golden: "Sunset", dusk: "Dusk", night: "Night", day: "Day" } as const;

/** Keyboard hint to gamepad hint. An empty string hides the line on a pad. */
function padKey(key: string, driving: boolean, activity: boolean) {
  const table: Record<string, string> = {
    "W A S D": "L stick",
    "A D": "L stick",
    W: "Up",
    S: "Down",
    "W S": "RT  LT",
    Shift: "RB",
    E: "A",
    M: "Y",
    C: "View",
    B: "LB",
    N: "R3",
    Q: "B",
    H: "L3",
    Esc: "Start",
    Space: driving ? "X" : activity ? "A" : "X",
    "Hold Space": "Hold A",
    Release: "Release",
    "1 - 9": "",
  };
  return table[key] ?? key;
}

/**
 * Move the pad's highlight round whatever menu is on top. Buttons are found by where they sit
 * on screen, so every sheet works without listing its own order.
 */
function padNav(dir: Nav) {
  const roots = document.querySelectorAll<HTMLElement>("[data-menu]");
  const root = roots[roots.length - 1];
  if (!root || root.querySelector('[data-playing="1"]')) return;
  const items = [...root.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]")].filter((el) => el.offsetParent !== null);
  if (!items.length) return;
  const cur = items.find((el) => el.dataset.padfocus === "1") ?? null;
  const first = () => root.querySelector<HTMLElement>("[data-primary]:not(:disabled)") ?? root.querySelector<HTMLElement>("[data-menu-body] button:not(:disabled)") ?? items[0]!;
  const focus = (el: HTMLElement) => {
    for (const i of document.querySelectorAll<HTMLElement>('[data-padfocus="1"]')) delete i.dataset.padfocus;
    el.dataset.padfocus = "1";
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  if (dir === "accept") {
    (cur ?? first()).click();
    return;
  }
  if (dir === "back") return;
  if (!cur || dir === "init") {
    if (!cur) focus(first());
    return;
  }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === cur) continue;
    const r = el.getBoundingClientRect();
    const dx = r.left + r.width / 2 - ax;
    const dy = r.top + r.height / 2 - ay;
    const along = dir === "left" ? -dx : dir === "right" ? dx : dir === "up" ? -dy : dy;
    const across = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
    if (along < 6) continue;
    const score = along + across * 2.4;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (best) focus(best);
}

export function Hud({ game, hud }: { game: Game; hud: HudState }) {
  const fade = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const markText = useRef<HTMLSpanElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  const sweet = useRef<HTMLDivElement>(null);
  const aim = useRef<HTMLDivElement>(null);
  const tension = useRef<HTMLDivElement>(null);
  const goal = useRef<HTMLSpanElement>(null);
  const speed = useRef<HTMLSpanElement>(null);
  const drift = useRef<HTMLDivElement>(null);
  const nitro = useRef<HTMLDivElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const radar = useRef<HTMLCanvasElement>(null);
  const cue = useRef<HTMLDivElement>(null);
  const cueRing = useRef<HTMLDivElement>(null);
  const turn = useRef<HTMLDivElement>(null);
  const turnText = useRef<HTMLSpanElement>(null);
  const coarse = useMemo(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches, []);
  const touch = coarse || hud.touch;
  const hudRef = useRef(hud);
  hudRef.current = hud;
  useEffect(() => {
    game.onNav = padNav;
    return () => {
      game.onNav = null;
    };
  }, [game]);

  useLive(game, (l) => {
    if (fade.current) fade.current.style.opacity = String(l.fade);
    if (mark.current) {
      mark.current.style.display = l.markOn ? "flex" : "none";
      mark.current.style.left = `${l.markX * 100}%`;
      mark.current.style.top = `${l.markY * 100}%`;
      if (markText.current) markText.current.textContent = `${Math.round(l.markDist)} m`;
    }
    if (meter.current) meter.current.style.width = `${Math.min(1, l.meter) * 100}%`;
    if (sweet.current) {
      sweet.current.style.left = `${l.sweetLo * 100}%`;
      sweet.current.style.width = `${(l.sweetHi - l.sweetLo) * 100}%`;
    }
    if (aim.current) aim.current.style.left = `${50 + l.aim * 46}%`;
    if (tension.current) {
      tension.current.style.width = `${Math.min(1, l.tension) * 100}%`;
      tension.current.style.background = l.tension > 0.8 ? "#ff3b3b" : l.tension > 0.55 ? "#ffd23a" : "#39ff14";
    }
    if (goal.current) goal.current.textContent = l.markOn ? `${Math.round(l.markDist)} m` : "";
    if (speed.current) speed.current.textContent = String(Math.round(l.speed));
    if (drift.current) {
      drift.current.style.display = l.drift > 0 ? "block" : "none";
      if (l.drift > 0) drift.current.textContent = `DRIFT ${Math.round(l.drift)}`;
    }
    if (nitro.current) nitro.current.style.width = `${l.nitro * 100}%`;
    if (cue.current) {
      const on = l.cue < 48 && l.cue > -18;
      cue.current.style.display = on ? "flex" : "none";
      if (on && cueRing.current) {
        // The ring closes on the button as the gate comes up: press when it lands.
        const hot = Math.abs(l.cue) <= 8;
        cueRing.current.style.transform = `scale(${1 + Math.max(0, l.cue) / 20})`;
        cueRing.current.style.borderColor = hot ? "#39ff14" : "#ffd23a";
        cue.current.style.color = hot ? "#39ff14" : "#ffffff";
      }
    }
    if (turn.current) {
      const on = l.turn >= 0;
      turn.current.style.display = on ? "flex" : "none";
      if (on && turnText.current) turnText.current.textContent = l.turn < 8 ? "NOW" : `${Math.round(l.turn / 5) * 5} m`;
    }
    const rc = radar.current;
    const rg = rc?.getContext("2d");
    if (rc && rg) {
      const w = rc.width;
      const c = w / 2;
      rg.clearRect(0, 0, w, w);
      rg.fillStyle = "rgba(6,10,8,0.72)";
      rg.beginPath();
      rg.arc(c, c, c - 2, 0, Math.PI * 2);
      rg.fill();
      rg.strokeStyle = "rgba(57,255,20,0.55)";
      rg.lineWidth = 2;
      rg.stroke();
      rg.strokeStyle = "rgba(57,255,20,0.2)";
      rg.beginPath();
      rg.arc(c, c, (c - 2) / 2, 0, Math.PI * 2);
      rg.stroke();
      // Green ally, pink tagger, the two bases, a power-up, and grey for anything out of action.
      const colors = ["#39ff14", "#ff5ad1", "#39ff14", "#ff5ad1", "#ffd23a", "#6a6f76"];
      for (let i = 0; i < l.radarN; i++) {
        let x = l.radar[i * 3]!;
        let y = l.radar[i * 3 + 1]!;
        const kind = l.radar[i * 3 + 2]!;
        const d = Math.hypot(x, y);
        if (d > 0.92) {
          x *= 0.92 / d;
          y *= 0.92 / d;
        }
        rg.fillStyle = colors[kind] ?? "#fff";
        const px = c + x * (c - 2);
        const py = c - y * (c - 2);
        if (kind === 2 || kind === 3) rg.fillRect(px - 5, py - 5, 10, 10);
        else {
          rg.beginPath();
          rg.arc(px, py, kind === 4 ? 3.5 : 4.5, 0, Math.PI * 2);
          rg.fill();
        }
      }
      rg.fillStyle = "#ffffff";
      rg.beginPath();
      rg.moveTo(c, c - 7);
      rg.lineTo(c - 5, c + 5);
      rg.lineTo(c + 5, c + 5);
      rg.fill();
    }
    const el = mini.current;
    const g = el?.getContext("2d");
    const h = hudRef.current;
    if (el && g) drawMap(g, el.width, el.height, { cx: l.x, cz: l.z, scale: 0.62 }, { x: l.x, z: l.z, heading: l.heading, car: h.car, target: h.target, time: performance.now() / 1000, friends: h.crew.friends, route: game.autopilot.route, doors: game.doorways.ways }, false);
  });

  // Drag anywhere on the scene to look around.
  const drag = useRef<{ id: number; x: number; y: number; x0: number; y0: number; at: number } | null>(null);
  const scene = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const looked = useRef(0);
  /** With a mouse: what it is on, said beside it. */
  const hover = (x: number, y: number) => {
    const now = performance.now();
    if (now - looked.current < 90 || !scene.current || !tip.current) return;
    looked.current = now;
    const on = x >= 0 && !game.overlay && !game.activity && !game.busy && game.mode === "walk" && !hudRef.current.eyes;
    const p = on ? game.pointer.at((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2) : null;
    const label = p?.label ?? "";
    scene.current.style.cursor = label ? "pointer" : "";
    tip.current.style.display = label ? "block" : "none";
    if (!label) return;
    tip.current.textContent = label;
    tip.current.style.left = `${Math.min(x + 16, window.innerWidth - 260)}px`;
    tip.current.style.top = `${y + 18}px`;
  };
  // Through his own eyes with a mouse: a click takes hold of it, then it looks about and a click uses what is in front of him.
  const eyes = hud.eyes && !hud.film?.watching && !hud.overlay;
  useEffect(() => {
    if (!eyes) return;
    const held = () => document.pointerLockElement === document.body;
    const move = (e: MouseEvent) => held() && game.input.look(e.movementX * 0.0023, e.movementY * 0.0023);
    const down = (e: MouseEvent) => {
      if (held() && e.button === 0) game.input.press("interact");
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mousedown", down);
    return () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mousedown", down);
      if (held()) document.exitPointerLock?.();
    };
  }, [game, eyes]);
  const title = hud.mode === "title";
  const landing = useLanding(!!hud.cinema);
  const watching = !!hud.film?.watching;
  const playing = !title && !hud.overlay && !hud.cinema && !watching;
  const activity = hud.hoops || hud.ball || hud.bowl || hud.fish || hud.race || hud.laser || hud.bounce || hud.pit || hud.whack || hud.machine;
  const showMeter = !!hud.hoops || hud.bowl?.phase === "power" || hud.fish?.phase === "charge" || !!hud.bounce || !!hud.machine?.meter;
  const call = hud.hoops?.call || hud.ball?.call || hud.bowl?.call || hud.fish?.call || hud.race?.call || hud.laser?.call || hud.bounce?.call || hud.pit?.call || hud.whack?.call || hud.machine?.call || "";
  const count = hud.race?.phase === "count" ? hud.race.count : hud.laser?.phase === "count" ? hud.laser.count : 0;
  const outdoors = hud.place === "street";

  return (
    <div className="sr-root pointer-events-none absolute inset-0 overflow-hidden" data-game-page data-landing={landing ? "1" : undefined} data-pad={hud.pad ? "1" : "0"}>
      <div
        data-xr="hide"
        data-scene
        ref={scene}
        className="sr-touch pointer-events-auto absolute inset-0"
        onPointerDown={(e) => {
          game.sound.unlock();
          game.tap((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
          if (eyes && e.pointerType === "mouse") {
            if (document.pointerLockElement !== document.body) void Promise.resolve(document.body.requestPointerLock?.()).catch(() => undefined);
            return;
          }
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: performance.now() };
          hover(-1, 0);
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d && e.pointerType === "mouse") hover(e.clientX, e.clientY);
          if (!d || d.id !== e.pointerId) return;
          game.input.look((e.clientX - d.x) * 0.0055, (e.clientY - d.y) * 0.0042);
          d.x = e.clientX;
          d.y = e.clientY;
        }}
        onPointerLeave={() => hover(-1, 0)}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          // A click and not a drag: he goes there. While he is being watched the first click only takes him back.
          if (!d || e.pointerType !== "mouse" || e.button !== 0 || !playing) return;
          if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 7 || performance.now() - d.at > 450) return;
          if (game.roam.on) game.watch(false);
          game.pointer.click((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
        }}
        onPointerCancel={() => (drag.current = null)}
      />

      <div ref={tip} data-hover className="absolute z-30 hidden max-w-[244px] rounded-lg bg-black/80 px-2.5 py-1 text-xs font-extrabold text-white" />

      {playing && (
        <>
          {/* Objective marker in the world. */}
          <div ref={mark} data-xr="hide" className="absolute z-10 hidden -translate-x-1/2 -translate-y-1/2 flex-col items-center">
            <div className="h-4 w-4 rotate-45 border-2 border-[#06140a] bg-[#39ff14] shadow-[0_0_14px_rgba(57,255,20,0.9)]" />
            <span ref={markText} className="mt-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-black text-white" />
          </div>

          {/* Money and name. */}
          <div className="absolute left-3 top-3 z-20 flex flex-col items-start gap-1.5 sm:left-4 sm:top-4">
            <div className="flex flex-wrap items-stretch gap-2">
              <div className="sr-card px-3 pb-2 pt-2.5 sm:px-3.5">
                <div className="sr-label">Sackdollars</div>
                <div className="sr-figure mt-1.5">${hud.dollars.toLocaleString()}</div>
              </div>
              <div className="sr-card flex items-center gap-2.5 px-3 pb-2 pt-2.5 sm:px-3.5">
                <div>
                  <div className="sr-label">Respect</div>
                  <div className="sr-figure mt-1.5">{hud.respect}</div>
                </div>
                <div className="flex flex-col items-center">
                  <img data-badge src={hud.rank.badge} alt="" draggable={false} className="h-7 w-7" />
                  <span className="mt-0.5 hidden whitespace-nowrap text-[9px] font-bold uppercase tracking-wide text-white/55 sm:inline">{hud.rank.name}</span>
                </div>
              </div>
              {(hud.tickets > 0 || hud.place === "fun") && (
                <div className="sr-card px-3 pb-2 pt-2.5 sm:px-3.5">
                  <div className="sr-label">Tickets</div>
                  <div className="sr-figure mt-1.5">{hud.tickets}</div>
                </div>
              )}
            </div>
            {!activity && (
              <span className="sr-card sr-card-green hidden items-center gap-2.5 whitespace-nowrap !rounded-full px-3.5 py-1.5 text-[14px] font-medium md:inline-flex">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1fdc5a] shadow-[0_0_8px_#1fdc5a]" />
                {hud.district}
                {hud.street && <span className="text-white/70">- {hud.street}</span>}
                <span className="pl-1 text-white/55" title={PHASE_LABEL[hud.phase]}>{hud.clock}</span>
              </span>
            )}
          {hud.free && !hud.overlay && (
            <div data-roam={hud.roam === null ? "off" : "on"} className="pointer-events-auto flex items-center gap-2 whitespace-nowrap rounded-full border border-[#39ff14]/45 bg-black/75 py-1.5 pl-3.5 pr-1.5 text-sm font-extrabold text-white max-sm:max-w-[94vw]">
              {hud.roam === null ? (
                <>
                  <span className="text-white/75">Free Roam</span>
                  <button className="sr-btn sr-btn-green !px-3.5 !py-1.5 !text-xs" onClick={() => game.watch(true)}>
                    Watch Benji
                  </button>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#39ff14]" />
                  <span data-roam-doing className="min-w-0 max-w-[300px] truncate max-sm:max-w-[42vw]">{hud.roam}</span>
                  <button className="sr-btn sr-btn-ghost !px-3 !py-1.5 !text-xs" onClick={() => game.roam.skip()}>
                    Next
                  </button>
                  <button className="sr-btn sr-btn-green !px-3 !py-1.5 !text-xs" onClick={() => game.watch(false)}>
                    Take over
                  </button>
                </>
              )}
            </div>
          )}
            {hud.buff && <span className={`sr-chip !py-1 !text-[11px] !text-[#39ff14] ${hud.free ? "max-sm:hidden" : ""}`}>{hud.buff}</span>}
            {touch && outdoors && !activity && <canvas ref={mini} width={150} height={150} data-mini className="mt-1 h-[104px] w-[104px] rounded-xl max-sm:absolute max-sm:left-0 max-sm:top-[164px] max-sm:mt-0 border border-white/20 opacity-90" />}
          </div>

          {/* Mission. */}
          {hud.mission && !activity && <MissionCard key={`${hud.mission.chapter}${hud.mission.index}`} m={hud.mission} goal={goal} folds={touch} />}

          {hud.ball ? <ScoreBug b={hud.ball} touch={touch} /> : activity && <ActivityBar hud={hud} />}

          {/* Corner map. */}
          {!touch && outdoors && !hud.hoops && !hud.ball && !hud.fish && (
            <div className="absolute bottom-4 left-4 z-20">
              <div className="sr-card px-3 pb-2 pt-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="sr-label !text-[12px]">Memphis</span>
                  <span className="text-[10px] font-bold text-white/45">
                    {hud.pad ? "Y" : "M"}: map
                  </span>
                </div>
                <canvas ref={mini} width={220} height={190} className="h-[166px] w-[192px] rounded-md" />
              </div>
            </div>
          )}

          {/* Toast, talk, prompt. */}
          <div className={`absolute inset-x-0 z-20 flex flex-col items-center gap-2 px-3 sm:top-20 ${hud.free ? "top-[176px]" : "top-16"}`}>
            {hud.toast && (
              <div key={hud.toast} className="sr-panel sr-rise max-w-[92vw] px-4 py-2 text-center text-sm font-extrabold text-[#f4d77a]">
                {hud.toast}
              </div>
            )}
          </div>
          {call && (
            <div key={call} className="sr-pop absolute inset-x-0 top-[26%] z-20 px-4 text-center">
              <span className="sr-title text-3xl text-white drop-shadow-[0_3px_12px_rgba(0,0,0,0.95)] sm:text-5xl">{call}</span>
            </div>
          )}
          {count > 0 && (
            <div key={count} className="sr-pop absolute inset-0 z-20 flex items-center justify-center">
              <span className="sr-title sr-neon text-[120px] sm:text-[180px]">{count}</span>
            </div>
          )}
          {hud.race && !hud.race.kart && (
            <>
              <div ref={turn} style={{ display: "none" }} className="sr-panel absolute left-1/2 top-[196px] z-20 -translate-x-1/2 items-center gap-2 whitespace-nowrap px-3 py-1.5 text-sm font-black uppercase tracking-widest text-[#ffd23a]">
                <span className="text-xl leading-none">↱</span>
                Right turn
                <span ref={turnText} className="text-white" />
              </div>
              <div ref={cue} style={{ display: "none" }} className="absolute left-1/2 top-[72%] z-20 h-16 w-16 -translate-x-1/2 items-center justify-center text-white">
                <div ref={cueRing} className="absolute inset-0 rounded-full border-4 border-[#ffd23a]" />
                <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/70 bg-black/55 text-xl font-black">{hud.pad ? "A" : "E"}</div>
              </div>
            </>
          )}
          {hud.race?.wrongWay && <div className="sr-title sr-pulse absolute inset-x-0 top-[40%] z-20 text-center text-4xl text-[#ff3b3b] drop-shadow-lg">Wrong way</div>}
          {hud.jook?.on && <JookLane game={game} touch={touch} pad={hud.pad} />}
          {hud.laser && <FirstPersonView game={game} hud={hud} touch={touch} />}
          {hud.laser?.hit && <div className="absolute inset-0 z-10 bg-[#ff2aa0]/25" />}
          {hud.laser && <canvas ref={radar} width={132} height={132} className="absolute left-3 top-20 z-20 h-[104px] w-[104px] sm:top-24 sm:h-[132px] sm:w-[132px]" />}

          <div className={`absolute inset-x-0 z-20 flex flex-col items-center gap-2 px-3 ${touch ? "bottom-40 [@media(max-height:500px)]:bottom-3" : "bottom-6"}`}>
            {hud.dialogue && (
              <div className="sr-panel sr-rise flex max-w-[min(92vw,640px)] items-center gap-3 p-3">
                {hud.dialogue.portrait && <img src={hud.dialogue.portrait} alt="" className="h-14 w-14 shrink-0 rounded-lg border border-white/15 object-cover object-top" draggable={false} />}
                <div>
                  <div className="text-[11px] font-black uppercase tracking-widest text-[#39ff14]">{hud.dialogue.who}</div>
                  <div className="text-sm font-semibold leading-snug text-white">{hud.dialogue.text}</div>
                </div>
              </div>
            )}
            {hud.prompt && hud.roam === null && (
              <button className="sr-card sr-prompt sr-rise pointer-events-auto flex items-center gap-3 px-6 py-2 text-[16px] font-medium text-white" onClick={() => game.input.press("interact")}>
                <span className="sr-key">{hud.pad ? "A" : "E"}</span>
                {hud.prompt}
              </button>
            )}
            {hud.donut && !activity && !hud.driving && (
              <button data-bite className="sr-card pointer-events-auto flex items-center gap-3 px-5 py-2 text-[15px] font-medium text-white" onClick={() => game.donuts.bite()}>
                {!touch && !hud.pad && <span className="sr-key">F</span>}
                <img src={game.donuts.icon()} alt="" className="-my-1 h-9 w-9" />
                {hud.donut.bites ? "Another bite" : "Take a bite"} · {hud.donut.name}
                <span className="text-white/60">{hud.donut.of > 1 ? `${hud.donut.of - hud.donut.bites} left` : ""}{hud.donut.more ? ` · ${hud.donut.more} more in the bag` : ""}</span>
              </button>
            )}
            {showMeter && (
              <div className="w-[min(86vw,430px)]">
                <div className="mb-1 flex items-center justify-center gap-2 text-xs font-black uppercase tracking-widest text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                  {hud.hoops ? (
                    <>
                      Hold <span className="sr-key">{hud.pad ? "A" : "Space"}</span> / Shoot
                    </>
                  ) : hud.bowl ? (
                    "Power"
                  ) : hud.fish ? (
                    "Cast"
                  ) : hud.machine ? (
                    hud.machine.act === "Pull" ? "Pull" : hud.machine.act === "Play" ? "Timing" : hud.machine.act === "Hop" ? "Height" : "Power"
                  ) : (
                    "Landing"
                  )}
                </div>
                <div className="relative h-5 overflow-hidden rounded-full border-2 border-white/40 bg-black/75">
                  <div ref={sweet} className="absolute inset-y-0 bg-[#39ff14]/70" />
                  <div ref={meter} className="absolute inset-y-0 left-0 border-r-4 border-white bg-white/25" />
                </div>
              </div>
            )}
            {hud.bowl && <Scorecard hud={hud} />}
            {(hud.bowl?.phase === "aim" || hud.bowl?.phase === "power") && (
              <div className="relative h-3 w-64 rounded-full border border-white/25 bg-black/70">
                <div className="absolute left-1/2 top-0 h-full w-[18%] -translate-x-1/2 rounded-full bg-[#39ff14]/40" />
                <div ref={aim} className="absolute top-1/2 h-5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded bg-white shadow" />
              </div>
            )}
            {hud.fish?.phase === "reel" && (
              <div className="w-72 max-w-[80vw]">
                {/* The one thing to know while it is on the line. */}
                <div
                  className="mx-auto mb-2 w-fit rounded-full px-5 py-1.5 text-sm font-black uppercase tracking-[0.2em]"
                  style={hud.fish.running ? { background: "#ff3b3b", color: "#fff" } : { background: "#39ff14", color: "#06140a" }}
                >
                  {hud.fish.running ? (touch ? "Let go" : "Let go of Space") : touch ? "Hold to reel" : "Hold Space: reel"}
                </div>
                <div className="mb-1 flex justify-between text-[10px] font-black uppercase tracking-widest text-white/70">
                  <span>Line tension</span>
                  <span>{hud.fish.distance} m out</span>
                </div>
                <div className="h-4 overflow-hidden rounded-full border border-white/25 bg-black/70">
                  <div ref={tension} className="h-full rounded-full" />
                </div>
              </div>
            )}
            {hud.fish?.fish && (
              <div className="sr-panel sr-pop px-5 py-3 text-center">
                {hud.fish.fish.img && <img data-catch src={hud.fish.fish.img} alt="" draggable={false} className="mx-auto mb-1.5 h-24 max-w-[250px] object-contain drop-shadow-[0_5px_10px_rgba(0,0,0,0.6)] [@media(max-height:520px)]:h-14" />}
                <div className="text-[10px] font-black uppercase tracking-widest" style={{ color: hud.fish.fish.color }}>
                  {hud.fish.fish.rarity}
                </div>
                <div className="sr-title text-2xl text-white">{hud.fish.fish.name}</div>
                <div className="text-sm font-bold text-white/80">
                  {hud.fish.fish.lb} lb <span className="mx-1 text-white/30">|</span> <span className="text-[#39ff14]">${hud.fish.fish.pay}</span>
                </div>
              </div>
            )}
          </div>

          {hud.auto && hud.roam === null && (
            <div data-autopilot className={`absolute left-1/2 z-20 -translate-x-1/2 ${touch ? "bottom-4" : "bottom-24"}`}>
              <div className="flex items-center gap-2 rounded-full border border-[#39ff14]/50 bg-black/75 px-4 py-2 text-sm font-extrabold text-white">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#39ff14]" />
                Autopilot to {hud.auto}
                {!touch && <span className="sr-key">{hud.pad ? "LB" : "B"}</span>}
                {!touch && <span className="text-white/60">take the wheel</span>}
              </div>
            </div>
          )}

          {hud.shop && !hud.overlay && (hud.shop.basket.length > 0 || hud.shop.facts > 1) && (
            <div data-basket className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 gap-3 whitespace-nowrap rounded-full bg-black/70 px-4 py-1.5 text-xs font-extrabold text-white max-sm:top-[172px]">
              {hud.shop.basket.length > 0 && (
                <span>
                  {game.shopping.kind === "cart" ? "Cart" : "Basket"} {hud.shop.basket.reduce((a, b) => a + b.n, 0)} · ${hud.shop.total}
                </span>
              )}
              {hud.shop.facts > 1 && (
                <span className="text-[#ffd23a]">
                  Stories {hud.shop.read}/{hud.shop.facts}
                </span>
              )}
            </div>
          )}

          {hud.radio?.id && (
            <div data-tuned className={`absolute z-20 ${touch ? "right-3 top-[172px]" : "bottom-[104px] right-52"}`}>
              <div className="flex items-center gap-2 rounded-full border border-white/20 bg-black/75 px-3 py-1.5 text-xs font-extrabold text-white">
                <span className={`h-2 w-2 rounded-full ${hud.radio.status === "live" ? "bg-[#39ff14]" : hud.radio.status === "lost" ? "bg-[#ff3b3b]" : "animate-pulse bg-[#ffd23a]"}`} />
                {hud.radio.name} {hud.radio.freq}
                {hud.radio.status !== "live" && <span className="text-white/60">{hud.radio.status === "lost" ? "not answering" : "tuning in"}</span>}
              </div>
            </div>
          )}

          {/* Speed. */}
          {(hud.driving || hud.race) && (
            <div className={`absolute z-20 text-right ${touch ? "left-[36%] top-[84px] -translate-x-1/2" : hud.driving ? "bottom-4 right-52" : "bottom-24 right-5"}`}>
              <div className="sr-title text-5xl text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.9)] sm:text-6xl">
                <span ref={speed}>0</span>
                <span className="ml-1 text-lg text-white/60">MPH</span>
              </div>
              <div ref={drift} className="sr-title text-2xl text-[#f4d77a] drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]" style={{ display: "none" }} />
              {hud.race && !hud.race.kart && (
                <div className="ml-auto mt-1 w-40">
                  <div className="mb-0.5 text-[10px] font-black uppercase tracking-widest text-[#5ac8ff]">Nitro</div>
                  <div className="h-2.5 overflow-hidden rounded-full border border-white/25 bg-black/70">
                    <div ref={nitro} className="h-full bg-gradient-to-r from-[#2a8cff] to-[#9fe0ff]" />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Keys. */}
          {!touch && (
            <div key={hud.mode} data-xr="hide" className="sr-hints absolute bottom-4 right-4 z-20 flex flex-col items-end gap-1">
              {(hud.roam === null ? hud.hints : ([["V", "Take over"], ["Mouse", "Look around"], ["M", "Map"], ["P", "Pause"]] as [string, string][])).map(([k, v]) => {
                const label = hud.pad ? padKey(k, hud.driving || !!hud.race, !!activity) : k;
                if (!label) return null;
                return (
                  <div key={k + v} className="flex items-center gap-2 rounded-md bg-black/55 px-2 py-1 text-[11px] font-bold text-white/85">
                    <span>{v}</span>
                    <span className="sr-key">{label}</span>
                  </div>
                );
              })}
            </div>
          )}

          {touch && <Touch game={game} hud={hud} />}
          {(touch || !activity) && (
            <div className={`pointer-events-auto absolute right-3 z-20 flex gap-1.5 ${activity ? "top-[84px]" : "top-[128px]"}`}>
              {!activity && <CrewChip game={game} hud={hud} />}
              {touch && !activity && (hud.driving || hud.place === "street") && (
                <IconBtn label={hud.driving ? (hud.auto ? "Drive" : "Auto") : hud.riding ? "Swap" : "Ride"} onClick={() => game.rideKey()} />
              )}
              {touch && hud.radio && <IconBtn label="Radio" onClick={() => game.open("radio")} />}
              {touch && !activity && <IconBtn label="Map" onClick={() => game.open("map")} />}
              {touch && (!activity || hud.race) && <IconBtn label="View" onClick={() => game.nextView()} />}
              {touch && <IconBtn label="Pause" onClick={() => game.open("pause")} />}
            </div>
          )}
        </>
      )}

      {eyes && playing && <div data-xr="hide" className="absolute left-1/2 top-1/2 z-10 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 shadow-[0_0_4px_#000]" />}
      {hud.film && watching && !hud.overlay && <FilmBar game={game} film={hud.film} hud={hud} />}
      <Cinema card={hud.cinema} landing={landing} touch={touch} pad={hud.pad} />
      {hud.headset?.on && !hud.overlay && <HeadsetBar game={game} headset={hud.headset} />}
      <Party game={game} />
      {title && <Title game={game} hud={hud} />}
      {hud.overlay === "pause" && <Pause game={game} hud={hud} />}
      {hud.overlay === "map" && <MapScreen game={game} hud={hud} />}
      {hud.overlay === "shop" && <Shop game={game} hud={hud} />}
      {hud.overlay === "wardrobe" && <Wardrobe game={game} hud={hud} />}
      {hud.overlay === "prizes" && <Prizes game={game} hud={hud} />}
      {hud.overlay === "food" && <FoodMenu game={game} hud={hud} />}
      {hud.overlay === "video" && <VideoScreen game={game} />}
      {hud.overlay === "tinyy" && <TinyyLive game={game} />}
      {hud.overlay === "court" && <CourtMenu game={game} hud={hud} />}
      {hud.overlay === "garage" && <Garage game={game} hud={hud} />}
      {hud.overlay === "table" && <TableScreen game={game} hud={hud} />}
      {hud.overlay === "arcade" && hud.cabinet && <Arcade game={game} id={hud.cabinet} />}
      {hud.overlay === "results" && <ResultsCard game={game} hud={hud} />}
      {hud.overlay === "photo" && <Photo game={game} hud={hud} />}
      {hud.overlay === "album" && <Album game={game} hud={hud} />}
      {hud.overlay === "online" && <CrewScreen game={game} hud={hud} />}
      {hud.overlay === "account" && <AccountScreen game={game} hud={hud} />}
      {hud.overlay === "partners" && <PartnersScreen game={game} hud={hud} />}
      {hud.overlay === "lab" && <LabScreen game={game} hud={hud} />}
      {hud.overlay === "cinema" && <PictureScreen game={game} hud={hud} />}
      {hud.overlay === "shelf" && <ShelfScreen game={game} hud={hud} />}
      {hud.overlay === "till" && <TillScreen game={game} hud={hud} />}
      {hud.overlay === "scan" && <ScanScreen game={game} hud={hud} />}
      {hud.overlay === "radio" && <RadioScreen game={game} hud={hud} />}
      {hud.overlay === "loadout" && <Loadout game={game} hud={hud} touch={touch} />}
      {hud.invite && !title && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-[45] flex justify-center px-3">
          <div data-invite className="sr-panel sr-pop pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-3 !border-[#39ff14]/60 !bg-[#070a09] px-4 py-3">
            <div className="min-w-0">
              <div className="text-[10px] font-black uppercase tracking-widest text-[#39ff14]">Your crew  ·  {hud.invite.left}s</div>
              <div className="text-sm font-extrabold text-white">
                {hud.invite.name} wants a game of {hud.invite.game}
              </div>
            </div>
            <div className="flex gap-2">
              <button data-invite-yes className="sr-btn sr-btn-green px-4 py-2" onClick={() => game.board.accept()}>
                Play
              </button>
              <button data-invite-no className="sr-btn sr-btn-ghost px-3 py-2" onClick={() => game.board.decline()}>
                Not now
              </button>
            </div>
          </div>
        </div>
      )}
      {hud.marker && !title && !hud.overlay && <MarkerView key={hud.marker.id} m={hud.marker} game={game} />}
      {hud.reveal && !title && <RevealCard key={hud.reveal.img} r={hud.reveal} />}

      <div ref={fade} data-still data-xr="hide" className="pointer-events-none absolute inset-0 z-50 bg-black" style={{ opacity: 1 }} />
    </div>
  );
}

/** The opening shot: bars top and bottom, a title that comes and goes, and how to get past it. */
/** A postcard just collected or a badge just earned, held up over whatever is on screen. */
function RevealCard({ r }: { r: Reveal }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[13%] z-[45] flex justify-center px-4 [@media(max-height:520px)]:top-2">
      <div data-reveal className="sr-panel sr-pop flex max-w-[94vw] flex-col items-center px-5 py-4 text-center [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:gap-4 [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-2.5 [@media(max-height:520px)]:text-left">
        <img
          src={r.img}
          alt=""
          draggable={false}
          className={
            r.round
              ? "h-32 w-32 drop-shadow-[0_6px_16px_rgba(0,0,0,0.7)] sm:h-40 sm:w-40 [@media(max-height:520px)]:h-20 [@media(max-height:520px)]:w-20"
              : "w-[300px] max-w-full -rotate-2 rounded-md border-[5px] border-white shadow-[0_10px_26px_rgba(0,0,0,0.7)] sm:w-[400px] [@media(max-height:520px)]:w-[190px]"
          }
        />
        <div className="mt-3 [@media(max-height:520px)]:mt-0">
          <div className="text-[10px] font-black uppercase tracking-[0.22em] text-[#39ff14]">{r.kicker}</div>
          <div className="sr-title text-2xl text-white sm:text-3xl">{r.title}</div>
          <div className="text-xs font-bold text-[#f4d77a] sm:text-sm">{r.sub}</div>
        </div>
      </div>
    </div>
  );
}

/** True for a moment after the opening is over: the bars draw back and everything else comes up. */
function useLanding(flying: boolean) {
  const [flown, setFlown] = useState(false);
  if (flying && !flown) setFlown(true);
  useEffect(() => {
    if (flying) return;
    const down = setTimeout(() => setFlown(false), 700);
    return () => clearTimeout(down);
  }, [flying]);
  return flown && !flying;
}

/**
 * What he is out to do. It stays until it is done, but on a phone it only says it in full for a few
 * seconds when it is new, then folds to one line out of the way. A tap opens it again.
 */
function MissionCard({ m, goal, folds }: { m: NonNullable<HudState["mission"]>; goal: Ref<HTMLSpanElement>; folds: boolean }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (!folds || !open) return;
    const t = setTimeout(() => setOpen(false), 8000);
    return () => clearTimeout(t);
  }, [folds, open]);
  const far = <span ref={goal} className="shrink-0 whitespace-nowrap text-[12px] font-bold uppercase text-[#1fdc5a]" />;
  if (folds && !open)
    return (
      <button
        data-mission="folded"
        aria-expanded={false}
        aria-label={`Mission: ${m.title}. Tap for more.`}
        className="sr-card sr-card-green pointer-events-auto absolute right-3 top-[176px] z-20 flex max-w-[56vw] items-center gap-2 !rounded-full px-3.5 py-2 text-left sm:right-4 sm:top-4 sm:max-w-[min(40vw,300px)]"
        onClick={() => setOpen(true)}
      >
        <span className="min-w-0 truncate text-[12px] font-bold text-white">{m.title}</span>
        {far}
      </button>
    );
  return (
    <div
      data-mission="open"
      className={`sr-card sr-card-green absolute right-3 top-[176px] z-20 w-[min(56vw,400px)] px-3.5 py-3 sm:right-4 sm:top-4 sm:w-[min(46vw,400px)] ${folds ? "pointer-events-auto" : ""}`}
      onClick={folds ? () => setOpen(false) : undefined}
    >
      <div className="flex items-center justify-between gap-3 text-[11px] font-bold uppercase tracking-[0.13em] text-[#1fdc5a]">
        <span>{m.chapter}</span>
        <span className="flex items-center gap-[3px]" aria-label={`${m.index} of ${m.total}`}>
          {Array.from({ length: m.total }, (_, i) => (
            <span key={i} className={`hidden h-1.5 rounded-full sm:block ${i + 1 === m.index ? "w-4 bg-[#f0bb3c]" : i + 1 < m.index ? "w-1.5 bg-[#1fdc5a]" : "w-1.5 bg-white/20"}`} />
          ))}
          <span className="ml-1.5 text-white/45">
            {m.index}/{m.total}
          </span>
        </span>
      </div>
      <div className="mt-1.5 text-[15px] font-medium leading-tight text-white sm:text-[17px]">{m.title}</div>
      <div className="mt-1 flex items-end justify-between gap-3">
        <div className="text-[11px] leading-snug text-white/60 sm:text-[12.5px]">{m.detail}</div>
        {far}
      </div>
    </div>
  );
}

/** The opening's titles. The bars stay a moment after it, to draw back rather than vanish. */
function Cinema({ card: now, landing, touch, pad }: { card: { title: string; sub: string } | null; landing: boolean; touch: boolean; pad: boolean }) {
  if (!now && !landing) return null;
  const card = now ?? { title: "", sub: "" };
  const bar = "absolute inset-x-0 h-[9vh] bg-black transition-transform duration-[600ms] ease-in-out";
  return (
    <div data-still className="pointer-events-none absolute inset-0 z-30">
      <div className={`${bar} top-0`} style={{ transform: now ? "none" : "translateY(-100%)" }} />
      <div className={`${bar} bottom-0`} style={{ transform: now ? "none" : "translateY(100%)" }} />
      <div key={card.title} className="sr-cinema absolute inset-x-0 bottom-[16vh] flex flex-col items-center px-4 text-center" style={{ opacity: card.title ? 1 : 0 }}>
        <div className="sr-title text-5xl leading-none text-white sm:text-7xl" style={{ textShadow: "0 0 34px rgba(57,255,20,0.55), 0 4px 22px rgba(0,0,0,0.85)" }}>
          {card.title}
        </div>
        <div className="mt-2 text-xs font-extrabold uppercase tracking-[0.5em] text-[#39ff14] sm:text-sm" style={{ textShadow: "0 2px 10px rgba(0,0,0,0.9)" }}>
          {card.sub}
        </div>
      </div>
      <div style={{ opacity: now ? 1 : 0 }} className="absolute bottom-[2.6vh] right-4 text-[10px] font-bold uppercase tracking-[0.25em] text-white/55">{touch ? "Tap to skip" : pad ? "Press A to skip" : "Press E or Space to skip"}</div>
    </div>
  );
}

/** The way into playing with friends, and at a glance how many of the crew are on the line. */
function CrewChip({ game, hud }: { game: Game; hud: HudState }) {
  const c = hud.crew;
  const on = c.friends.filter((f) => f.link === "connected").length;
  return (
    <button data-crew-chip className="sr-chip !px-3 !py-2 !text-[11px] uppercase" onClick={() => game.open("online")}>
      <span className={`h-2 w-2 rounded-full ${c.status === "waiting" ? "sr-pulse" : ""}`} style={{ background: c.status === "linked" ? "#39ff14" : c.status === "waiting" ? "#f4d77a" : "#ffffff55" }} />
      {c.code ? (on ? `Crew  ·  ${on + 1}` : `Crew ${c.code}`) : "Friends"}
    </button>
  );
}

function IconBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="sr-chip !px-3 !py-2 !text-[11px] uppercase" onClick={onClick}>
      {label}
    </button>
  );
}

function Stat({ label, children, tone }: { label: string; children: ReactNode; tone?: string }) {
  return (
    <div className="px-3 text-center sm:px-4">
      <div className="text-[9px] font-black uppercase tracking-widest text-white/50 sm:text-[10px]">{label}</div>
      <div className="sr-title text-2xl sm:text-3xl" style={{ color: tone ?? "#fff" }}>
        {children}
      </div>
    </div>
  );
}

/** The score of a live game, the way the broadcast has it, with the read-out of the last shot under it. */
function ScoreBug({ b, touch }: { b: NonNullable<HudState["ball"]>; touch: boolean }) {
  const side = (name: string, n: number, on: boolean, tone: string) => (
    <div className="flex items-stretch">
      <div className="w-1.5" style={{ background: tone }} />
      <div className="flex w-[104px] flex-col justify-center px-2.5 py-1.5 sm:w-[158px]">
        <span className="truncate text-[11px] font-black uppercase tracking-wide text-white sm:text-[13px]">{name}</span>
        <span className="mt-1 h-1 w-8 rounded-full" style={{ background: on ? "#f0bb3c" : "rgba(255,255,255,0.14)" }} />
      </div>
      <div className="sr-title flex w-11 items-center justify-center bg-white/10 text-3xl text-white sm:w-14 sm:text-4xl">{n}</div>
    </div>
  );
  return (
    <>
      <div data-scorebug className="sr-panel absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-stretch overflow-hidden !p-0 sm:top-4">
        {side(b.names[0], b.us, b.poss === 0, "#39ff14")}
        <div className="flex w-14 flex-col items-center justify-center bg-black/60 px-1 sm:w-16">
          <span className="sr-title text-2xl sm:text-3xl" style={{ color: b.clock <= 3 ? "#ff5a5a" : "#f4d77a" }}>
            {b.clock}
          </span>
          <span className="text-[8px] font-black uppercase tracking-widest text-white/50 sm:text-[9px]">To {b.to}</span>
        </div>
        {side(b.names[1], b.them, b.poss === 1, "#ff4a4a")}
      </div>
      <div className="absolute left-1/2 top-[76px] z-20 flex -translate-x-1/2 flex-col items-center gap-1.5 sm:top-[88px]">
        {!b.clear && <div className="rounded-full bg-[#ff4a4a] px-4 py-1 text-xs font-black uppercase tracking-widest text-white">Take it back past the arc</div>}
        {b.takeover && <div className="rounded-full bg-gradient-to-r from-[#ff3b1e] to-[#ffb01e] px-4 py-1 text-xs font-black uppercase tracking-widest text-white">Takeover</div>}
      </div>
      {b.grade && (
        <div data-shot-grade className="sr-card absolute right-3 top-24 z-20 px-4 py-2.5 text-right sm:right-6 sm:top-28" style={{ borderColor: b.grade.tone }}>
          <div className="sr-title text-2xl leading-none sm:text-3xl" style={{ color: b.grade.tone }}>
            {b.grade.timing}
          </div>
          <div className="mt-1 text-[11px] font-bold uppercase tracking-wide text-white/75">{b.grade.look}</div>
        </div>
      )}
      <div className={`sr-card absolute bottom-4 left-4 z-20 hidden items-center gap-3 px-3.5 py-2.5 ${touch ? "" : "sm:flex"}`}>
        <div className="text-center">
          <div className="sr-label">OVR</div>
          <div className="sr-title text-3xl leading-none text-[#39ff14]">{b.ovr}</div>
        </div>
        <div>
          <div className="text-[13px] font-bold text-white">{b.line}</div>
          <div className="mt-1.5 h-1.5 w-36 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full" style={{ width: `${b.gas * 100}%`, background: b.gas < 0.25 ? "#ff4a4a" : "#ffd23a" }} />
          </div>
          <div className="mt-1 text-[9px] font-black uppercase tracking-widest text-white/45">Wind</div>
        </div>
      </div>
    </>
  );
}

function ActivityBar({ hud }: { hud: HudState }) {
  const h = hud.hoops;
  const b = hud.bowl;
  const f = hud.fish;
  const r = hud.race;
  const l = hud.laser;
  const t = hud.bounce;
  const p = hud.pit;
  return (
    <div className="sr-panel absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center divide-x divide-white/10 py-2 sm:top-4">
      {h && (
        <>
          <Stat label={h.rival ? "Benji" : h.kind === "practice" ? "Buckets" : "Score"} tone={h.fire ? "#ff8a1e" : "#39ff14"}>
            {h.kind === "practice" ? h.made : h.score}
          </Stat>
          {h.rival ? (
            <>
              <Stat label={h.rival.name} tone="#ff5a5a">
                {h.rival.score}
              </Stat>
              <Stat label={h.rival.yours ? "Your shot" : "Block it"} tone={h.rival.yours && h.rival.clock <= 3 ? "#ff5a5a" : "#f4d77a"}>
                {h.rival.yours ? h.rival.clock : <span className="text-base sm:text-lg">JUMP</span>}
              </Stat>
            </>
          ) : h.kind === "practice" ? (
            <Stat label="Clock">
              <span className="text-base sm:text-lg">OFF</span>
            </Stat>
          ) : (
            <Stat label="Time" tone={h.left <= 10 ? "#ff5a5a" : undefined}>
              {h.left}
            </Stat>
          )}
          <Stat label="Made">
            {h.made}/{h.shots}
          </Stat>
          <Stat label="Range" tone="#f4d77a">
            <span className="text-base sm:text-lg">{h.range}</span>
          </Stat>
        </>
      )}
      {b && (
        <>
          <Stat label="Frame">{b.frame}</Stat>
          <Stat label="Ball">{Math.min(3, b.ball)}</Stat>
          <Stat label="Score" tone="#39ff14">
            {b.total}
          </Stat>
          <Stat label="Best">{b.best || "--"}</Stat>
        </>
      )}
      {f && (
        <>
          <Stat label="Bait">{f.bait}</Stat>
          <Stat label="Cooler" tone="#39ff14">
            {f.cooler}
          </Stat>
          <Stat label="Worth" tone="#f4d77a">
            ${f.value}
          </Stat>
        </>
      )}
      {r && (
        <>
          <Stat label="Place" tone={r.place === 1 ? "#39ff14" : "#fff"}>
            {r.place}
            <span className="text-sm text-white/50">/{r.racers}</span>
          </Stat>
          <Stat label="Lap">
            {r.lap}
            <span className="text-sm text-white/50">/{r.laps}</span>
          </Stat>
          <Stat label="Time">{formatClock(r.time)}</Stat>
          <Stat label="Record" tone="#f4d77a">
            {r.best ? formatClock(r.best) : "--"}
          </Stat>
        </>
      )}
      {l && (
        <>
          <Stat label="Green" tone="#39ff14">
            {l.us}
          </Stat>
          <Stat label="Time" tone={l.left <= 20 ? "#ff5a5a" : undefined}>
            {Math.floor(l.left / 60)}:{String(l.left % 60).padStart(2, "0")}
          </Stat>
          <Stat label="Pink" tone="#ff5ad1">
            {l.them}
          </Stat>
          <Stat label="You">{l.score}</Stat>
          {l.power && (
            <Stat label="Power" tone="#ffd23a">
              <span className="text-base sm:text-lg">{l.power}</span>
            </Stat>
          )}
        </>
      )}
      {t && (
        <>
          <Stat label="Score" tone="#39ff14">
            {t.score}
          </Stat>
          <Stat label="Time" tone={t.left <= 5 ? "#ff5a5a" : undefined}>
            {t.left}
          </Stat>
          <Stat label="Combo" tone="#f4d77a">
            x{Math.max(1, t.combo)}
          </Stat>
        </>
      )}
      {hud.machine?.stats.map(([label, value, tone]) => (
        <Stat key={label} label={label} tone={tone}>
          {value}
        </Stat>
      ))}
      {hud.whack && (
        <>
          <Stat label="Score" tone="#39ff14">
            {hud.whack.score}
          </Stat>
          <Stat label="Time" tone={hud.whack.left <= 5 ? "#ff5a5a" : undefined}>
            {hud.whack.left}
          </Stat>
          <Stat label="Moles">{hud.whack.hits}</Stat>
        </>
      )}
      {p && (
        <>
          <Stat label="Gold" tone="#f4d77a">
            {p.found}/{p.total}
          </Stat>
          <Stat label="Time" tone={p.left <= 5 ? "#ff5a5a" : undefined}>
            {p.left}
          </Stat>
        </>
      )}
    </div>
  );
}

function Scorecard({ hud }: { hud: HudState }) {
  const b = hud.bowl!;
  return (
    <div className="sr-panel flex max-w-[96vw] overflow-hidden text-center">
      {Array.from({ length: 10 }, (_, i) => {
        const marks = b.marks[i] ?? [];
        const live = i === b.frame - 1;
        return (
          <div key={i} className={`w-9 border-r border-white/10 last:border-r-0 sm:w-12 ${live ? "bg-[#39ff14]/15" : ""}`}>
            <div className="border-b border-white/10 text-[9px] font-black text-white/45">{i + 1}</div>
            <div className="h-5 text-xs font-black tracking-wide text-[#f4d77a]">{marks.join(" ")}</div>
            <div className="h-6 text-sm font-black text-white">{b.totals[i] ?? ""}</div>
          </div>
        );
      })}
    </div>
  );
}

function Touch({ game, hud }: { game: Game; hud: HudState }) {
  const pad = useRef<HTMLDivElement>(null);
  const nub = useRef<HTMLDivElement>(null);
  const id = useRef<number | null>(null);
  const set = (e: React.PointerEvent) => {
    const el = pad.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    game.input.setStick(x, -y);
    if (nub.current) nub.current.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
  };
  const end = () => {
    id.current = null;
    game.input.setStick(0, 0);
    if (nub.current) nub.current.style.transform = "translate(0px, 0px)";
  };
  // The sights stay up until the button is pressed again; they come down when the match is over.
  const [aimed, setAimed] = useState(false);
  const fp = !!hud.laser;
  useEffect(() => {
    if (!fp) {
      game.input.key("aim", false);
      setAimed(false);
    }
  }, [fp, game]);
  const act = hud.ball ? hud.ball.acts.shoot : hud.hoops ? "Shoot" : hud.fish ? "Reel" : hud.bowl ? "Go" : hud.race ? "Drift" : hud.driving ? "Brake" : hud.laser ? "Fire" : hud.bounce ? "Jump" : hud.whack ? "Whack" : hud.machine ? hud.machine.act : hud.mode === "walk" ? "Jump" : "Act";
  const run = hud.race && !hud.race.kart ? "Nitro" : hud.hoops ? "Move" : hud.driving ? "Hover" : hud.riding ? "Fast" : "Run";
  const activity = hud.mode !== "walk" && hud.mode !== "drive";
  const Hold = ({ a, label, big }: { a: Action; label: string; big?: boolean }) => (
    <button
      className={`sr-touch flex items-center justify-center rounded-full border-2 border-white/40 bg-black/55 font-black uppercase text-white active:bg-[#39ff14]/50 ${big ? "h-20 w-20 text-sm" : "h-14 w-14 text-[11px]"}`}
      onPointerDown={(e) => {
        e.preventDefault();
        game.sound.unlock();
        game.input.hold(a, true);
      }}
      onPointerUp={() => game.input.hold(a, false)}
      onPointerCancel={() => game.input.hold(a, false)}
      onPointerLeave={() => game.input.hold(a, false)}
    >
      {label}
    </button>
  );
  return (
    <>
      <div
        ref={pad}
        className="sr-touch pointer-events-auto absolute bottom-6 left-5 z-30 flex h-32 w-32 items-center justify-center rounded-full border-2 border-white/30 bg-black/35"
        onPointerDown={(e) => {
          game.sound.unlock();
          id.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          set(e);
        }}
        onPointerMove={(e) => {
          if (id.current === e.pointerId) set(e);
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div ref={nub} className="h-14 w-14 rounded-full border border-white/50 bg-white/30" />
      </div>
      {hud.laser ? (
        // First person: fire under the thumb, sights and reload beside it, sprint and dash above.
        <div data-fp-pad className="pointer-events-auto absolute bottom-6 right-4 z-30 flex items-end gap-2">
          <div className="flex flex-col gap-2">
            <Hold a="back" label="Quit" />
            <Hold a="reload" label="Reload" />
          </div>
          <div className="flex flex-col gap-2">
            <Hold a="interact" label="Dash" />
            <button
              data-aim
              className={`sr-touch flex h-14 w-14 items-center justify-center rounded-full border-2 text-[11px] font-black uppercase text-white ${aimed ? "border-[#39ff14] bg-[#39ff14]/45" : "border-white/40 bg-black/55"}`}
              onPointerDown={(e) => {
                e.preventDefault();
                game.sound.unlock();
                game.input.hold("aim", !aimed);
                setAimed(!aimed);
              }}
            >
              Aim
            </button>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Hold a="run" label="Sprint" />
            <Hold a="action" label="Fire" big />
          </div>
        </div>
      ) : (
        <div className="pointer-events-auto absolute bottom-6 right-4 z-30 flex items-end gap-2">
          <div className="flex flex-col gap-2">
            {activity && <Hold a="back" label="Quit" />}
            {hud.ball && <Hold a="aim" label="Move" />}
            <Hold a="run" label={hud.ball ? "Sprint" : run} />
          </div>
          <div className="flex flex-col items-center gap-2">
            <Hold a="interact" label={hud.ball?.acts.pass || "E"} />
            <Hold a="action" label={act} big />
          </div>
        </div>
      )}
    </>
  );
}
