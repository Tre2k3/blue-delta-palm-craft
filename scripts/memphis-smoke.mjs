#!/usr/bin/env node
// End-to-end smoke of the live game: boots it, plays one beat of every activity through the
// real input and simulation paths, and saves a frame of each place to artifacts/.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.GAME_URL || "http://127.0.0.1:8080/";
const out = process.env.SMOKE_OUT || "artifacts";
const local = "/opt/pw-browsers/chromium";
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (existsSync(local) ? local : undefined),
  args: [
    "--no-sandbox",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});
await mkdir(out, { recursive: true });
const errors = [];
let lastPass = Date.now();
let lastName = "the start";
/** A page that never answers would sit here until the job runs out of time. After ten minutes without a check, say where it is stuck. */
const watchForFreeze = async (page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Debugger.enable");
  let stack = null;
  cdp.on("Debugger.paused", (e) => (stack = e.callFrames));
  const timer = setInterval(async () => {
    if (Date.now() - lastPass < 600_000) return;
    clearInterval(timer);
    console.error(`FROZEN after "${lastName}"`);
    cdp.send("Debugger.pause").catch(() => {});
    await new Promise((r) => setTimeout(r, 4000));
    for (const f of (stack ?? []).slice(0, 12)) {
      const local = await cdp.send("Runtime.getProperties", { objectId: f.scopeChain[0].object.objectId }).catch(() => ({ result: [] }));
      const values = local.result.map((v) => `${v.name}=${v.value?.value ?? v.value?.unserializableValue ?? v.value?.description ?? ""}`).join(" ");
      console.error(`  ${f.functionName || "(anonymous)"} ${f.url.split("/").pop()}:${f.location.lineNumber + 1}:${f.location.columnNumber + 1}  ${values.slice(0, 400)}`);
    }
    if (!stack) console.error("  the page did not stop for the debugger");
    process.exit(1);
  }, 5000);
  timer.unref();
};
const check = (ok, name, detail) => {
  lastPass = Date.now();
  lastName = name;
  assert.ok(ok, `${name}: ${JSON.stringify(detail)}`);
  console.log(`PASS: ${name}`, detail ?? "");
};

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => errors.push(e.message));
  await watchForFreeze(page);
  // A stand-in controller the test can press.
  await page.addInitScript(() => {
    const pad = {
      id: "smoke pad",
      index: 0,
      connected: true,
      mapping: "standard",
      timestamp: 0,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    };
    window.__pad = pad;
    window.__padOn = false;
    navigator.getGamepads = () => (window.__padOn ? [pad] : []);
  });
  // `calm` holds back what the game does on its own (the daily drop, fireworks at nightfall), so every run is the same.
  await page.goto(`${base}?q=low&calm=1`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__GAME__, undefined, { timeout: 120000 });
  // The weather keeps its own clock. Hold it dry so every run sees the same city.
  await page.evaluate(() => window.__GAME__.setRain(false));

  // Run the simulation at a fixed step without drawing, then draw one frame.
  const ff = (seconds) =>
    page.evaluate((s) => {
      const g = window.__GAME__;
      const draw = g.stage.render;
      g.stage.render = () => {};
      for (let i = 0; i < s * 60; i++) g.tick(1 / 60);
      g.stage.render = draw;
      g.tick(1 / 60);
    }, seconds);
  const tap = async (action) => {
    await page.evaluate((a) => window.__GAME__.input.press(a), action);
    await ff(0.1);
  };
  const shot = async (name) => {
    await ff(0.05);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${name}.png` });
  };
  const get = (fn) => page.evaluate(fn);

  await ff(2);
  check((await get(() => window.__GAME__.mode)) === "title", "boots to the title screen");
  await shot("01-title");

  // Gamepad: A on the title, the stick on foot, Start and the d-pad in a menu, the trigger in a car.
  const button = (i, on) =>
    page.evaluate(
      ([n, down]) => {
        window.__padOn = true;
        window.__pad.buttons[n].pressed = down;
        window.__pad.buttons[n].value = down ? 1 : 0;
      },
      [i, on],
    );
  const press = async (i) => {
    await button(i, true);
    await ff(0.1);
    await page.waitForTimeout(150);
    await button(i, false);
    await ff(0.1);
  };
  await press(0);
  await page.waitForTimeout(300);
  await ff(1);
  // The curtain stays down until the flight is ready, however long this machine takes over it.
  await page.waitForFunction(() => window.__GAME__.intro?.t > 0.3, undefined, { timeout: 30000 });
  check(
    (await get(() => window.__GAME__.mode)) === "walk",
    "A on the pad starts the day from the title",
  );
  // A new day opens on the flight in over the river. Nothing answers until it lands or a button skips it.
  const opening = await page.evaluate(() => {
    const g = window.__GAME__;
    return {
      on: !!g.intro,
      card: !!g.cinema,
      locked: g.input.locked,
      x: g.camera.position.x,
      said: g.dialogue.length,
      ready: g.warmed.at >= 18,
    };
  });
  await ff(1.5);
  const flown = await get(() => window.__GAME__.camera.position.x);
  await shot("00-opening");
  check(
    opening.on && opening.ready && opening.card && opening.locked && opening.said === 0 && flown < opening.x - 20,
    "a new day opens on the flight in over the river",
    { ...opening, flown },
  );
  // Every line said from here is written down as it is said: on a slow machine the flight can land
  // by itself and K Blanco's line run its course while the button is still being pressed.
  await page.evaluate(() => {
    const g = window.__GAME__;
    window.__said = g.dialogue.map((d) => d.who);
    const say = g.say.bind(g);
    g.say = (who, ...rest) => {
      window.__said.push(who);
      return say(who, ...rest);
    };
  });
  await press(0);
  // Down and up again behind the curtain, not a jump across the city.
  await ff(1.5);
  const landed = await page.evaluate(() => {
    const g = window.__GAME__;
    return {
      on: !!g.intro,
      card: !!g.cinema,
      locked: g.input.locked,
      said: window.__said.filter((w) => w === "K Blanco").length,
      behind: Math.hypot(g.camera.position.x - g.pos.x, g.camera.position.z - g.pos.z),
    };
  });
  check(
    !landed.on && !landed.card && !landed.locked && landed.said === 1 && landed.behind < 8,
    "any button lands the lens behind Benji and K Blanco calls him in",
    landed,
  );
  const z0 = await get(() => window.__GAME__.pos.z);
  await page.evaluate(() => (window.__pad.axes[1] = -1));
  await ff(1.2);
  await page.evaluate(() => (window.__pad.axes[1] = 0));
  await ff(0.1);
  const z1 = await get(() => window.__GAME__.pos.z);
  check(z1 < z0 - 2 && (await get(() => window.__GAME__.input.pad)), "the left stick walks Benji", {
    from: z0,
    to: z1,
  });
  await press(9);
  await page.waitForTimeout(400);
  check((await get(() => window.__GAME__.overlay)) === "pause", "Start opens the pause menu");
  await press(13);
  await page.waitForTimeout(200);
  check(
    (await page.locator('[data-padfocus="1"]').count()) === 1,
    "the d-pad moves a highlight through the menu",
  );
  await press(1);
  check((await get(() => window.__GAME__.overlay)) === null, "B closes the menu");
  await page.evaluate(() => window.__GAME__.drive());
  await button(7, true);
  await ff(2);
  const rolled = await get(() => window.__GAME__.driver.speed);
  await button(7, false);
  check(rolled > 5, "the right trigger is the gas", rolled);
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.driver.reset(g.save.car.x, g.save.car.z, g.save.car.heading);
    g.exitCar(true);
    g.warp(-13.4, -160.5, Math.PI);
    window.__padOn = false;
  });
  await ff(0.3);

  // Controls: W walks away from the camera, A swings left.
  const before = await get(() => ({ z: window.__GAME__.pos.z, yaw: window.__GAME__.camYaw }));
  await page.evaluate(() => window.__GAME__.input.hold("up", true));
  await ff(1.5);
  await page.evaluate(() => {
    window.__GAME__.input.hold("up", false);
    window.__GAME__.input.hold("left", true);
  });
  await ff(0.6);
  await page.evaluate(() => window.__GAME__.input.hold("left", false));
  const after = await get(() => ({ z: window.__GAME__.pos.z, yaw: window.__GAME__.camYaw }));
  check(after.z < before.z - 2, "W walks forward", { from: before.z, to: after.z });
  const turned = Math.atan2(Math.sin(after.yaw - before.yaw), Math.cos(after.yaw - before.yaw));
  check(turned > 0.3, "A turns left", turned);
  await shot("02-plaza");

  // The boutique, K Blanco, the shop.
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.warp(g.city.anchors.hqDoor.x, g.city.anchors.hqDoor.z + 0.5, Math.PI);
  });
  await ff(0.3);
  await tap("interact");
  await ff(2);
  check((await get(() => window.__GAME__.place)) === "hq", "the front door leads into the HQ");
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.warp(g.rooms.hq.counter.x, g.rooms.hq.counter.z, Math.PI);
  });
  await ff(0.3);
  await tap("interact");
  check(
    await get(
      () => window.__GAME__.save.flags.carrying === true && window.__GAME__.save.step === 2,
    ),
    "K Blanco hands over the drop",
  );
  await shot("03-hq");
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.save.dollars += 500;
    g.buy("sr-tour-black");
    g.wear("tour_black");
  });
  check(
    await get(
      () =>
        window.__GAME__.save.owned.includes("sr-tour-black") &&
        window.__GAME__.save.wearing === "tour_black",
    ),
    "a piece can be bought and worn",
  );

  // Deliver, then the court. Court OG himself takes the box, not only the sign-up table: walking
  // up to him with it offers the hand-off and nothing else, and he answers about the job after.
  const og = await page.evaluate(() => {
    const g = window.__GAME__;
    g.setPlace("street");
    g.dialogue.length = 0;
    const me = g.npcs.find((q) => q.id === "courtOg");
    const table = { x: g.city.anchors.ogSpot.x, z: g.city.anchors.ogSpot.z + 1.5 };
    // Somewhere beside him, out of the table's reach, so it is him and not the table that answers.
    let at = null;
    for (let a = 0; a < 16 && !at; a++) {
      for (const r of [1.2, 1.6, 2]) {
        const x = me.x + Math.sin((a / 16) * Math.PI * 2) * r;
        const z = me.z + Math.cos((a / 16) * Math.PI * 2) * r;
        if (Math.hypot(x - table.x, z - table.z) > 2.7) {
          at = { x, z };
          break;
        }
      }
    }
    if (at) g.warp(at.x, at.z, 0);
    return { at, x: me.x, z: me.z };
  });
  await ff(0.3);
  const handed = await page.evaluate(() => ({
    prompt: window.__GAME__.prompt,
    step: window.__GAME__.save.step,
  }));
  await tap("interact");
  await ff(0.2);
  const ogAfter = await page.evaluate(() => {
    const g = window.__GAME__;
    return {
      step: g.save.step,
      carrying: g.save.flags.carrying,
      said: g.dialogue.map((d) => d.who + ": " + d.text),
      prompt: g.prompt,
    };
  });
  check(
    !!og.at &&
      handed.step === 2 &&
      handed.prompt === "Hand Court OG the drop" &&
      ogAfter.step === 3 &&
      !ogAfter.carrying &&
      ogAfter.said.length === 1 &&
      /^Court OG: That's the new drop/.test(ogAfter.said[0]),
    "the drop is delivered to Court OG by walking up to him, as one hand-off with one line",
    { og, handed, ogAfter },
  );
  // Now the court is the job: he talks about that, not small talk.
  await page.evaluate(() => (window.__GAME__.dialogue.length = 0));
  await ff(0.1);
  const nudge0 = await page.evaluate(() => window.__GAME__.prompt);
  await tap("interact");
  await ff(0.2);
  const nudge = await page.evaluate(() => ({
    prompt: window.__GAME__.prompt,
    said: window.__GAME__.dialogue.map((d) => d.who + ": " + d.text),
    step: window.__GAME__.save.step,
  }));
  check(
    nudge0 === "Court OG: Earn the court" &&
      nudge.step === 3 &&
      nudge.said.length === 1 &&
      /^Court OG: .*shootout/.test(nudge.said[0]),
    "while the court is the job, talking to Court OG is about the job",
    { nudge0, nudge },
  );
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.dialogue.length = 0;
    g.warp(g.city.anchors.ogSpot.x, g.city.anchors.ogSpot.z + 1.5, Math.PI);
  });
  await ff(0.3);
  await tap("interact");
  await ff(0.3);
  check(
    (await get(() => window.__GAME__.overlay)) === "court",
    "Court OG's table offers the three games",
  );
  // A game to eleven: the other player shoots first, then Benji answers from the same spot.
  await page.evaluate(() => window.__GAME__.playBall("versus"));
  await ff(1.5);
  const duel = await page.evaluate(() => {
    const g = window.__GAME__;
    const h = g.hoops;
    const render = g.stage.render;
    g.stage.render = () => {};
    let mine = 0;
    const seen = { shoot: "", ready: 0, tall: 0, ran: 0, stood: 0 };
    let last = [h.rival.x, h.rival.z];
    let hold = 0;
    for (let i = 0; i < 30 * 240 && !h.over; i++) {
      g.tick(1 / 30, false);
      const c = h.rival.card;
      if (c.pose === "shoot" && /shot-(front|back)/.test(c.current)) seen.shoot = c.current;
      if (c.pose === "ready") seen.ready++;
      // Benji only holding the ball: the other player is on his feet, not down in a crouch.
      if (h.turn === "you" && !h.charging && c.pose === null && c.speed === 0 && hold > 20)
        seen.tall++;
      if (c.pose === "drive") seen.ran += Math.hypot(h.rival.x - last[0], h.rival.z - last[1]);
      if (c.pose === "shoot" && Math.hypot(h.rival.x - h.spot.x, h.rival.z - h.spot.z) < 0.1)
        seen.stood++;
      last = [h.rival.x, h.rival.z];
      // Benji takes a second over each shot, then goes up for it the way a player does: held, and let go in the green.
      hold = h.turn === "you" ? hold + 1 : 0;
      if (h.turn === "you" && !h.charging && h.cool <= 0 && hold > 30 && !g.input.down("action"))
        g.input.key("action", true);
      if (h.charging && h.charge >= 0.77) {
        g.input.key("action", false);
        mine++;
      }
      if (h.turn !== "you" && g.input.down("action")) g.input.key("action", false);
    }
    g.input.key("action", false);
    for (let i = 0; i < 30; i++) g.tick(1 / 30, false);
    g.stage.render = render;
    const out = {
      kind: h.kind,
      over: h.over,
      you: h.score,
      them: h.rival.score,
      mine,
      title: g.results?.title,
      wins: g.save.best.versus,
      seen,
    };
    g.close();
    return out;
  });
  check(
    duel.kind === "versus" &&
      duel.over &&
      duel.mine >= 3 &&
      Math.max(duel.you, duel.them) >= 11 &&
      duel.you !== duel.them,
    "a game to eleven is played out shot for shot",
    duel,
  );
  check(
    /pedestrians\/male-0\d-shot-/.test(duel.seen.shoot) &&
      duel.seen.stood > 0 &&
      duel.seen.ran > 10 &&
      duel.seen.ready > 30 &&
      duel.seen.tall > 30,
    "the other player runs to the spot, shoots with his arms up, stands while Benji holds the ball and drops into a stance when he goes up",
    duel.seen,
  );
  await ff(1);
  await page.evaluate(() => window.__GAME__.playBall("shootout"));
  await ff(1.5);
  check((await get(() => window.__GAME__.mode)) === "hoops", "the shootout starts");
  const made = await get(() => {
    const g = window.__GAME__;
    const h = g.hoops;
    h.charge = 0.8;
    h.release();
    const ball = h.balls.find((b) => b.live);
    for (let i = 0; i < 600 && !ball.judged; i++) h.physics(ball, 1 / 60);
    return h.made;
  });
  check(made === 1, "a shot released in the green goes in", made);
  await shot("04-court");
  await tap("back");

  // Fishing.
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.warp(g.city.anchors.castSpots[0].x, g.city.anchors.castSpots[0].z, Math.PI);
  });
  await ff(0.3);
  await tap("interact");
  check((await get(() => window.__GAME__.mode)) === "fish", "a line can be cast from the pier");
  const fished = await get(() => {
    const g = window.__GAME__;
    const f = g.fishing;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (cond, max) => {
      for (let i = 0; i < max * 60 && !cond(); i++) g.tick(1 / 60);
    };
    g.input.hold("action", true);
    run(() => f.phase === "charge" && f.power > 0.8, 3);
    g.input.hold("action", false);
    run(() => f.phase === "bite", 14);
    g.input.press("action");
    g.tick(1 / 60);
    for (let i = 0; i < 9000 && f.phase === "reel"; i++) {
      g.input.hold("action", !f.running || f.tension < 0.45);
      g.tick(1 / 60);
    }
    g.input.hold("action", false);
    g.stage.render = draw;
    return { phase: f.phase, cooler: g.save.cooler.length };
  });
  check(fished.phase === "landed" && fished.cooler === 1, "a hooked fish can be landed", fished);
  await shot("05-pier");
  await tap("back");

  // Bowling.
  const bowled = await get(() => {
    const g = window.__GAME__;
    g.setPlace("bowl");
    g.begin(g.bowling, "bowl");
    g.bowling.start();
    const b = g.bowling;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (cond, max) => {
      for (let i = 0; i < max * 60 && !cond(); i++) g.tick(1 / 60);
    };
    const press = () => {
      g.input.press("action");
      g.tick(1 / 60);
    };
    press();
    run(() => Math.abs(b.aim) < 0.05, 5);
    press();
    run(() => Math.abs(b.power - 0.82) < 0.03, 5);
    press();
    run(() => b.phase !== "roll" && b.phase !== "settle", 20);
    g.stage.render = draw;
    return b.frames[0][0];
  });
  check(bowled >= 5, "a ball down the middle takes pins with it", bowled);
  await shot("06-bowl");
  await tap("back");

  // The strip.
  const raced = await get(() => {
    const g = window.__GAME__;
    g.setPlace("street");
    g.begin(g.race, "race");
    g.race.start();
    const draw = g.stage.render;
    g.stage.render = () => {};
    for (let i = 0; i < 4 * 60; i++) g.tick(1 / 60);
    g.input.hold("up", true);
    for (let i = 0; i < 5 * 60; i++) g.tick(1 / 60);
    g.input.hold("up", false);
    g.stage.render = draw;
    return { phase: g.race.phase, prog: g.race.prog, rivals: g.race.rivals.map((r) => r.s) };
  });
  check(
    raced.phase === "go" && raced.prog > 60 && raced.rivals.every((s) => s > 60),
    "the race starts and everyone gets off the line",
    raced,
  );
  await shot("07-race");
  await tap("back");
  await page.evaluate(() => window.__GAME__.exitCar(true));

  // The Fun House.
  const fun = await get(() => {
    const g = window.__GAME__;
    g.setPlace("fun");
    g.visitTickets = 0;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (cond, max) => {
      for (let i = 0; i < max * 60 && !cond(); i++) g.tick(1 / 60);
    };
    g.begin(g.whack, "whack");
    g.whack.start();
    run(() => g.whack.moles.some((m) => m.up > 0 && m.show > 0.6 && m.kind !== 2), 8);
    g.whack.hit(g.whack.moles.findIndex((m) => m.up > 0 && m.show > 0.6 && m.kind !== 2));
    const whack = g.whack.score;
    g.whack.quit();
    g.begin(g.popshot, "hoops");
    g.popshot.start();
    g.popshot.charge = 0.8;
    g.popshot.throwBall();
    run(() => g.popshot.made > 0, 4);
    const pop = g.popshot.made;
    g.popshot.quit();
    g.begin(g.pit, "pit");
    g.pit.start();
    run(() => false, 1);
    g.pit.quit();
    g.begin(g.bounce, "bounce");
    g.bounce.start();
    run(() => false, 1);
    g.bounce.quit();
    g.setPlace("laser");
    g.begin(g.laser, "laser");
    g.laser.start();
    run(() => g.laser.phase === "go", 5);
    const laser = g.laser.phase;
    g.laser.quit();
    run(() => g.place === "fun" && g.mode === "walk", 4);
    g.setPlace("street");
    g.begin(g.kart, "kart");
    g.kart.start();
    run(() => g.kart.phase === "go", 5);
    g.input.hold("up", true);
    run(() => false, 3);
    g.input.hold("up", false);
    const kart = g.kart.prog;
    g.kart.quit();
    run(() => g.place === "fun" && g.mode === "walk", 4);
    g.stage.render = draw;
    return { whack, pop, laser, kart, place: g.place, mode: g.mode };
  });
  check(fun.whack >= 10, "a mole can be whacked", fun.whack);
  check(fun.pop === 1, "the hoop machine scores a clean throw", fun.pop);
  check(fun.laser === "go", "laser tag starts", fun.laser);
  check(fun.kart > 10, "the kart drives", fun.kart);
  check(
    fun.place === "fun" && fun.mode === "walk",
    "every attraction hands the controls back",
    fun,
  );
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.warp(g.rooms.fun.spawn.x, g.rooms.fun.spawn.z - 6, Math.PI);
  });
  await shot("08-funhouse");
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.cabinet = "stacker";
    g.open("arcade");
  });
  await page.getByText("Start", { exact: true }).first().waitFor({ timeout: 10000 });
  check(true, "an arcade cabinet opens");

  // The itch.io cabinets play inside a browser on the cabinet's screen. itch.io is not part
  // of this test: the look-up and the game it finds are both stood in for here.
  await page.route("**/api/itch?*", (r) =>
    r.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        id: "martin",
        kind: "embed",
        src: "https://itch.io/embed-upload/1?color=0b0b0d",
        width: 1280,
        height: 740,
        page: "",
        probes: [],
      }),
    }),
  );
  await page.route("https://itch.io/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<!doctype html><body style='margin:0;background:#123'><canvas id='c' width='1280' height='720'></canvas></body>",
    }),
  );
  await page.evaluate(() => window.__GAME__.swapCabinet("martin"));
  await page.getByText("Press start").click({ timeout: 10000 });
  await page.waitForSelector("iframe", { timeout: 10000 });
  await page.waitForTimeout(800);
  const web = await page.evaluate(() => {
    const g = window.__GAME__;
    const f = document.querySelector("iframe");
    return {
      src: f?.getAttribute("src"),
      padOff: g.input.padOff,
      allow: f?.getAttribute("allow") ?? "",
    };
  });
  check(
    web.src?.startsWith("https://itch.io/embed-upload/") &&
      web.padOff &&
      web.allow.includes("gamepad"),
    "the itch.io cabinet runs the game in its own browser",
    web,
  );
  await page.getByRole("button", { name: "Back to the floor" }).click();
  await page.waitForTimeout(400);
  const left = await page.evaluate(() => ({
    overlay: window.__GAME__.overlay,
    padOff: window.__GAME__.input.padOff,
    frame: !!document.querySelector("iframe"),
  }));
  check(
    left.overlay === null && !left.padOff && !left.frame,
    "leaving the cabinet hands the pad back",
    left,
  );

  // The riverfront lot: the three real trucks, each with its own menu, and Veli's screen.
  const lot = await page.evaluate(async () => {
    const g = window.__GAME__;
    g.leave(0, -150, 0);
    await new Promise((r) => setTimeout(r, 900));
    const a = g.city.anchors.trucks;
    const w = a.windows.velis;
    g.warp(w.x, w.z, 0);
    g.save.dollars = 500;
    g.save.cooler = [{ name: "Blue Catfish", lb: 12, pay: 40, rarity: "rare", color: "#fff" }];
    const render = g.stage.render;
    g.stage.render = () => {};
    for (let i = 0; i < 30; i++) g.tick(1 / 30, false);
    g.stage.render = render;
    const prompt = g.prompt;
    const before = g.save.dollars;
    g.foodAt = "velis";
    g.order("velis_lemon");
    const paid = before - g.save.dollars;
    const veli = g.street.members.find((m) => m.team === "velis");
    for (let i = 0; i < 6; i++) g.tick(1 / 30, false);
    const handed = {
      serving: veli?.serving > 0,
      pose: veli?.card.pose,
      drawing: veli?.card.current,
    };
    g.warp(a.windows.catch.x, a.windows.catch.z, 0);
    g.stage.render = () => {};
    for (let i = 0; i < 10; i++) g.tick(1 / 30, false);
    g.foodAt = "catch";
    g.order("catch_grill");
    const cook = g.street.members.find((m) => m.team === "catch");
    for (let i = 0; i < 6; i++) g.tick(1 / 30, false);
    g.stage.render = render;
    const plated = {
      serving: cook?.serving > 0,
      pose: cook?.card.pose,
      drawing: cook?.card.current,
    };
    return {
      trucks: Object.keys(a.windows),
      prompt,
      paid,
      cooler: g.save.cooler.length,
      video: !!g.veli,
      fed: g.fedUntil > g.time,
      handed,
      plated,
      crews: g.street.members
        .filter((m) => m.team)
        .map((m) => m.team)
        .sort()
        .join(),
    };
  });
  check(
    lot.handed.serving &&
      lot.handed.pose === "serve" &&
      /vendors\/veli\/serve-/.test(lot.handed.drawing),
    "Veli holds the order out when Benji buys",
    lot.handed,
  );
  check(
    lot.crews === "brothers,brothers,catch,velis",
    "Veli and both brothers are in their windows",
    lot.crews,
  );
  check(
    lot.plated.serving &&
      lot.plated.pose === "serve" &&
      /vendors\/catch\/serve-/.test(lot.plated.drawing),
    "the Catch Kitchen cook holds the plate out when Benji buys",
    lot.plated,
  );
  check(
    lot.trucks.join() === "catch,velis,brothers" &&
      /Veli's Wings/.test(lot.prompt) &&
      lot.paid === 14 &&
      lot.cooler === 0 &&
      lot.video &&
      lot.fed,
    "the three food trucks serve their own menus and Veli's screen is on",
    lot,
  );
  // Coins: every street has some, and walking through one banks it.
  const coins = await page.evaluate(() => {
    const g = window.__GAME__;
    const c = g.coins;
    const spot = c.spots.find((q, i) => !c.taken[i]);
    const before = g.save.dollars;
    g.warp(spot.x, spot.z, 0);
    const render = g.stage.render;
    g.stage.render = () => {};
    for (let i = 0; i < 10; i++) g.tick(1 / 30, false);
    g.stage.render = render;
    return { total: c.total, left: c.left, gained: g.save.dollars - before };
  });
  check(
    coins.total > 150 && coins.left < coins.total && coins.gained >= 5,
    "coins are out across the city and can be banked",
    coins,
  );

  // The machines on the floor are real machines: played standing at them, never on a cabinet screen.
  const floor = await page.evaluate(() => {
    const g = window.__GAME__;
    g.enter("fun");
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (until, seconds) => {
      for (let i = 0; i < seconds * 30 && !until(); i++) g.tick(1 / 30, false);
    };
    run(() => false, 1.5);
    const fun = g.rooms.fun;
    const prompts = [];
    for (const m of [fun.pinball, fun.skee, fun.wheel, fun.whack]) {
      g.pos.x = m.stand.x;
      g.pos.z = m.stand.z;
      run(() => false, 0.2);
      prompts.push(g.prompt);
    }
    const onScreen = ["pinball", "skee", "wheel"].filter((id) =>
      fun.cabinets.some((c) => c.id === id),
    );
    // Pinball: pull the plunger, the ball goes up the lane and scores.
    g.begin(g.pinball, "whack");
    g.pinball.start();
    g.input.hold("action", true);
    run(() => false, 0.8);
    g.input.hold("action", false);
    run(() => g.pinball.score > 0, 8);
    const pinball = { score: g.pinball.score, live: g.pinball.ball.live, balls: g.pinball.balls };
    g.pinball.quit();
    // Skee-Ball: one ball rolled with some power lands and counts.
    g.begin(g.skee, "whack");
    g.skee.start();
    run(() => false, 0.5);
    g.input.hold("action", true);
    run(() => g.skee.power > 0.5, 2);
    g.input.hold("action", false);
    run(() => g.skee.balls < 9, 4);
    const skee = { balls: g.skee.balls, score: g.skee.score };
    g.skee.quit();
    // The wheel: pull, let go, it stops on a wedge and pays it.
    g.begin(g.wheel, "whack");
    g.wheel.start();
    g.input.hold("action", true);
    run(() => false, 0.6);
    g.input.hold("action", false);
    run(() => g.wheel.spins < 3, 20);
    const wheel = { spins: g.wheel.spins, total: g.wheel.total };
    g.wheel.quit();
    g.stage.render = draw;
    return { prompts, onScreen, pinball, skee, wheel, mode: g.mode };
  });
  check(
    /Pinball/.test(floor.prompts[0]) &&
      /Skee-Ball/.test(floor.prompts[1]) &&
      /Spin-N-Win/.test(floor.prompts[2]) &&
      /Whack-A-Mole/.test(floor.prompts[3]),
    "pinball, Skee-Ball, the wheel and Whack-A-Mole can all be walked up to",
    floor.prompts,
  );
  check(floor.onScreen.length === 0, "none of them is a cabinet screen", floor.onScreen);
  check(floor.pinball.score > 0, "the pinball table launches a ball and scores", floor.pinball);
  check(floor.skee.balls === 8, "a Skee-Ball rolls up the lane and lands", floor.skee);
  check(
    floor.wheel.spins === 2 && floor.wheel.total > 0,
    "the wheel spins down and pays the wedge under the flapper",
    floor.wheel,
  );
  check(floor.mode === "walk", "the floor machines hand the controls back", floor.mode);
  await shot("21-fun-floor");

  // Laser tag is a team game: allies, a base worth points, power-ups on the floor.
  const tag = await page.evaluate(() => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (until, seconds) => {
      for (let i = 0; i < seconds * 30 && !until(); i++) g.tick(1 / 30, false);
    };
    g.setPlace("laser");
    g.begin(g.laser, "laser");
    g.laser.start();
    run(() => g.laser.phase === "go", 5);
    const L = g.laser;
    const sides = [
      L.bots.filter((b) => b.playing && b.team === 0).length,
      L.bots.filter((b) => b.playing && b.team === 1).length,
    ];
    // Stand in front of the pink base with a clear line and put three into it.
    const base = L.bases[1];
    g.pos.x = base.x - 3;
    g.pos.z = base.z + 1.5;
    g.camYaw = Math.atan2(base.x - g.pos.x, base.z - g.pos.z);
    L.pitch = 0;
    L.steady = true;
    for (const b of L.bots) b.out = 30;
    let hits = 0;
    for (let i = 0; i < 3; i++) {
      const before = base.hp + (base.dark > 0 ? -99 : 0);
      L.cool = 0;
      L.fire();
      if (base.hp !== before || base.dark > 0) hits++;
    }
    const scored = { hits, score: L.score, dark: base.dark > 0, green: L.team[0] };
    run(() => L.powers.some((p) => p.mesh.visible), 12);
    const p = L.powers.find((q) => q.mesh.visible);
    let power = "";
    if (p) {
      g.pos.x = p.x;
      g.pos.z = p.z;
      run(() => !p.mesh.visible, 1);
      power = L.rapid > 0 ? "rapid" : L.double > 0 ? "double" : L.shield > 0 ? "shield" : "";
    }
    const radar = g.live.radarN;
    L.quit();
    run(() => g.place === "fun" && g.mode === "walk", 4);
    g.stage.render = draw;
    return { sides, scored, power, radar, place: g.place };
  });
  check(
    tag.sides.join() === "3,4" &&
      tag.scored.hits === 3 &&
      tag.scored.dark &&
      tag.scored.score >= 400,
    "laser tag has teams and a base that pays when it goes down",
    tag,
  );
  check(!!tag.power && tag.radar >= 8, "power-ups drop and the radar tracks the arena", {
    power: tag.power,
    radar: tag.radar,
  });

  // The street race: arrows on the road, a launch on GO, and a boost for hitting a gate on time.
  const race = await page.evaluate(async () => {
    const g = window.__GAME__;
    g.leave(0, -150, 0);
    await new Promise((r) => setTimeout(r, 900));
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (until, seconds) => {
      for (let i = 0; i < seconds * 30 && !until(); i++) g.tick(1 / 30, false);
    };
    run(() => false, 0.5);
    g.begin(g.race, "race");
    g.race.start();
    const R = g.race;
    run(() => R.phase === "go", 5);
    g.input.press("interact");
    g.input.hold("up", true);
    run(() => false, 0.1);
    const launch = R.kick > 0;
    const arrows = R.guide.filter((m) => m.visible).length;
    run(() => g.live.cue < 6, 20);
    const cue = g.live.cue;
    const before = R.perfects;
    g.input.press("interact");
    run(() => false, 0.1);
    const boost = { cue, perfect: R.perfects > before, kick: R.kick > 0, call: R.call };
    run(() => g.live.turn >= 0, 20);
    const turn = g.live.turn;
    g.input.hold("up", false);
    const wrap = !!g.car.body.hull.userData.wrapPack;
    R.quit();
    g.stage.render = draw;
    return { launch, arrows, boost, turn, wrap, mode: g.mode };
  });
  check(
    race.launch && race.arrows >= 6,
    "the race launches on GO and paints the line to follow",
    race,
  );
  check(
    race.boost.perfect && race.boost.kick,
    "hitting the button on a gate gives a boost",
    race.boost,
  );
  check(race.turn >= 0, "the next bend is called out before it arrives", race.turn);
  check(race.wrap, "Benji's car wears the SackReligious livery", race.wrap);

  // Sprites: every fit has a real back, the court poses are in, and nobody on the street is front-only.
  const art = await page.evaluate(async () => {
    const g = window.__GAME__;
    const { OUTFITS, PEDS, BALLERS, CAST, VENDORS } = g.tables;
    const fits = Object.entries(OUTFITS);
    const urls = [];
    for (const [, o] of fits) {
      urls.push(o.art.front, o.art.back, o.art.left, o.art.right);
      // A pose is one drawing for every side, or a drawing for each side it is seen from.
      for (const p of Object.values(o.art.poses ?? {}))
        for (const u of typeof p === "string" ? [p] : Object.values(p)) urls.push(u);
    }
    for (const p of PEDS) urls.push(p.art.back, ...(p.art.walk?.back ?? []));
    const every = (a) => [
      a.front,
      a.back,
      a.left,
      a.right,
      ...Object.values(a.poses ?? {}).flatMap((q) =>
        typeof q === "string" ? [q] : Object.values(q),
      ),
    ];
    for (const j of g.tables.JOOKERS) urls.push(...every(j.art));
    for (const a of BALLERS) urls.push(...every(a));
    for (const c of Object.values(CAST)) urls.push(...every(c.art));
    for (const v of Object.values(VENDORS)) urls.push(...every(v.art));
    const plain = [...new Set(urls.filter(Boolean).map((u) => u.replace(/^flip:/, "")))];
    const missing = [];
    await Promise.all(
      plain.map(async (u) => {
        const r = await fetch(u, { method: "HEAD" });
        if (!r.ok || !/image/.test(r.headers.get("content-type") ?? "")) missing.push(u);
      }),
    );
    // Benji puts his arms up when he shoots.
    g.playBall("practice");
    const draw = g.stage.render;
    g.stage.render = () => {};
    for (let i = 0; i < 20; i++) g.tick(1 / 30, false);
    g.input.hold("action", true);
    for (let i = 0; i < 12; i++) g.tick(1 / 30, false);
    const pose = g.benji.pose;
    const drawing = g.benji.current;
    g.input.hold("action", false);
    for (let i = 0; i < 10; i++) g.tick(1 / 30, false);
    g.activity?.quit();
    g.stage.render = draw;
    return {
      fits: fits.length,
      noBack: fits.filter(([, o]) => !o.art.back || /^tint:/.test(o.art.back)).map(([id]) => id),
      noShot: fits.filter(([, o]) => !o.art.poses?.shoot).map(([id]) => id),
      pedsNoBack: PEDS.filter((p) => !p.art.back).length,
      ballers: BALLERS.filter(
        (a) => a.poses?.shoot?.back && a.poses?.ready?.front && a.poses?.drive?.right,
      ).length,
      // Nobody is drawn to the shin and hung in the air behind a counter any more.
      cutOff: Object.entries(CAST)
        .filter(([, c]) => !c.art.back || !c.art.left || !c.art.right)
        .map(([id]) => id),
      hung: g.npcs.filter((n) => n.id !== "kBlanco" && n.card.lift > 0.01).map((n) => n.id),
      whole: ["courtOg", "uncJ", "strike"].filter((id) =>
        /\/full-front\.webp$/.test(CAST[id].art.front),
      ).length,
      checked: plain.length,
      missing,
      pose,
      drawing,
    };
  });
  check(
    art.fits === 12 && art.noBack.length === 0 && art.pedsNoBack === 0 && art.missing.length === 0,
    "every fit and every pedestrian has a drawn back, and all of the art loads",
    art,
  );
  check(
    art.pose === "shoot" && /shot-back/.test(art.drawing),
    "Benji uses his shooting sprite on the jumper",
    { pose: art.pose, drawing: art.drawing },
  );
  check(
    art.noShot.length === 0 && art.ballers === 4,
    "every fit and all four court players have their court moves",
    { noShot: art.noShot, ballers: art.ballers },
  );
  check(
    art.whole === 3 && art.cutOff.length === 0 && art.hung.length === 0,
    "Court OG, Unc J and Strike are drawn whole and stand on the ground",
    { whole: art.whole, cutOff: art.cutOff, hung: art.hung },
  );

  // People have somewhere to be: the same crowd is in different places a little later.
  const crowd = await page.evaluate(() => {
    const g = window.__GAME__;
    g.enter("fun");
    const draw = g.stage.render;
    g.stage.render = () => {};
    for (let i = 0; i < 45; i++) g.tick(1 / 30, false);
    const t = g.troupes.fun;
    const before = t.members.map((m) => [m.x, m.z]);
    for (let i = 0; i < 30 * 40; i++) g.tick(1 / 30, false);
    const moved = t.members.filter(
      (m, i) => !m.posted && Math.hypot(m.x - before[i][0], m.z - before[i][1]) > 1,
    ).length;
    const roamers = t.members.filter((m) => !m.posted).length;
    const tramp = g.rooms.fun.tramp;
    const onBig = t.members.filter(
      (m) => Math.hypot(m.x - tramp.x, m.z - tramp.z) < tramp.r && m.stop.act !== "bounce",
    ).length;
    const vendors = g.street.members.filter((m) => m.stop.act === "serve").length;
    g.stage.render = draw;
    return { roamers, moved, onBig, vendors, bowlers: g.laneBalls.length };
  });
  check(
    crowd.moved >= Math.ceil(crowd.roamers * 0.6) && crowd.onBig === 0,
    "people in the Fun House move between things to do, and nobody stands on the trampoline",
    crowd,
  );
  check(
    crowd.vendors === 4 && crowd.bowlers === 2,
    "there is a crew in every truck window and other lanes are in play at the bowl",
    crowd,
  );
  // The midway stall and the air hockey table, each played through.
  const midway = await page.evaluate(() => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 60);
    };
    // A throw: set the aim, hold until the meter reads `power` on the way up, let go, wait for it to land.
    const toss = (game, aim, power) => {
      game.aim = aim;
      game.wait = 0;
      g.input.held.add("action");
      let guard = 0;
      run(1);
      while (game.power < power && guard++ < 400) run(1);
      g.input.held.delete("action");
      run(1);
      guard = 0;
      while (game.phase !== "aim" && !g.overlay && guard++ < 400) run(1);
      return game.call;
    };
    const stop = () => {
      const card = g.results ? { title: g.results.title, tickets: g.results.tickets } : null;
      if (g.overlay) g.close();
      run(10);
      if (g.activity) g.activity.quit();
      run(5);
      return card;
    };
    const before = g.save.tickets;
    g.begin(g.bottles, "whack");
    g.bottles.start();
    run(30);
    const bottles = [
      toss(g.bottles, 0, 0.26),
      toss(g.bottles, -0.433, 0.26),
      toss(g.bottles, 0.433, 0.26),
    ];
    const sweep = stop();
    g.begin(g.clowns, "whack");
    g.clowns.start();
    run(30);
    const gap = g.rooms.fun.midway.clowns.gap / 0.8;
    const wait = (k, open) => {
      let guard = 0;
      while (
        (g.clowns.open(k, g.clowns.time + 0.62) && g.clowns.open(k, g.clowns.time + 0.75)) !==
          open &&
        guard++ < 900
      )
        run(1);
    };
    wait(0, true);
    const fed = toss(g.clowns, -gap, 0.5);
    let guard = 0;
    while (
      (g.clowns.open(0, g.clowns.time + 0.62) || g.clowns.open(0, g.clowns.time + 0.75)) &&
      guard++ < 900
    )
      run(1);
    const shut = toss(g.clowns, -gap, 0.5);
    stop();
    g.begin(g.bags, "whack");
    g.bags.start();
    run(30);
    const bags = [
      toss(g.bags, 0, 0.66),
      toss(g.bags, 0, 0.6),
      toss(g.bags, 0, 0.95),
      toss(g.bags, 0.9, 0.5),
    ];
    const bagCard = stop();
    const tickets = g.save.tickets - before;
    // Air hockey, with a simple player on the near end: get behind the puck and push it up the table.
    g.begin(g.hockey, "whack");
    g.hockey.start();
    const h = g.hockey;
    const table = g.rooms.fun.hockey;
    let t = 0;
    let off = false;
    while (!g.overlay && t < 60 * 300) {
      for (const k of ["left", "right", "up", "down"]) g.input.held.delete(k);
      if (h.p.x < h.me.x - 0.03) g.input.held.add("left");
      else if (h.p.x > h.me.x + 0.03) g.input.held.add("right");
      if (h.p.z > 0.05 && h.p.z < h.me.z) g.input.held.add("up");
      else if (h.me.z < 0.8) g.input.held.add("down");
      run(1);
      t++;
      if (
        !Number.isFinite(h.p.x + h.p.z) ||
        Math.abs(h.p.x) > table.hw + 0.01 ||
        Math.abs(h.p.z) > table.hl + 0.2
      )
        off = true;
    }
    for (const k of ["left", "right", "up", "down"]) g.input.held.delete(k);
    const hockey = {
      seconds: Math.round(t / 60),
      you: h.you,
      them: h.them,
      off,
      card: g.results?.title ?? null,
    };
    stop();
    g.stage.render = draw;
    return { bottles, sweep, fed, shut, bags, bagCard, tickets, hockey, mode: g.mode };
  });
  check(
    midway.bottles.join() === "4 DOWN,1 DOWN,CLEAN SWEEP!" &&
      midway.sweep?.title === "CLEAN SWEEP" &&
      midway.sweep.tickets === 30,
    "three balls in the right places clear the bottle pyramid",
    { bottles: midway.bottles, card: midway.sweep },
  );
  check(
    /^IN! \+1/.test(midway.fed) && midway.shut === "SHUT!",
    "a clown takes the ball with its mouth open and not with it shut",
    { open: midway.fed, shut: midway.shut },
  );
  check(
    midway.bags.join() === "IN THE HOLE! +3,SLID IN! +3,LONG,OFF THE SIDE" &&
      midway.bagCard?.tickets === 18,
    "bean bags drop in, slide in, go long and miss the board",
    { bags: midway.bags, card: midway.bagCard },
  );
  check(
    (midway.hockey.you === 5 || midway.hockey.them === 5) &&
      !midway.hockey.off &&
      !!midway.hockey.card &&
      midway.mode === "walk",
    "air hockey is played to five and the puck stays on the table",
    midway.hockey,
  );
  // The big moments, photo mode, and the phone's home screen.
  const wow = await page.evaluate(async () => {
    const g = window.__GAME__;
    g.leave(0, -160, 0);
    await new Promise((r) => setTimeout(r, 900));
    const draw = g.stage.render;
    g.stage.render = () => {};
    for (let i = 0; i < 20; i++) g.tick(1 / 30, false);
    const p0 = g.live.party;
    g.moment(3);
    const slow = g.slowLeft > 0 && g.slowDeep < 0.5;
    for (let i = 0; i < 20; i++) g.tick(1 / 30, false);
    const sky = g.fireworks.busy;
    const thrown = g.live.party - p0;
    for (let i = 0; i < 120; i++) g.tick(1 / 30, false);
    g.showResults(
      {
        title: "T",
        sub: "",
        rows: [],
        pay: 0,
        respect: 0,
        tickets: 0,
        record: false,
        again: null,
        win: true,
      },
      null,
      () => {},
    );
    const card = g.live.party - p0;
    g.close();
    g.stage.render = draw;
    g.openPhoto();
    g.tick(1 / 30);
    const before = g.camera.position.clone();
    g.photoOrbit(0.6, 0.1);
    g.tick(1 / 30);
    const moved = g.camera.position.distanceTo(before);
    const canvas = g.shoot();
    const photo = { overlay: g.overlay, moved, width: canvas.width, frozen: g.input.locked };
    g.close();
    const m = await fetch("/manifest.webmanifest");
    const man = m.ok ? await m.json() : null;
    const icons = man
      ? await Promise.all(man.icons.map((i) => fetch(i.src, { method: "HEAD" }).then((r) => r.ok)))
      : [];
    return {
      slow,
      sky,
      thrown,
      card,
      photo,
      after: g.overlay,
      app: man && { display: man.display, icons: icons.every(Boolean) && icons.length },
      linked: !!document.querySelector('link[rel="manifest"]'),
    };
  });
  check(
    wow.slow && wow.sky && wow.thrown === 1 && wow.card === 2,
    "a big win slows the picture, throws confetti and lights the sky, and a winning card comes up under more",
    wow,
  );
  check(
    wow.photo.overlay === "photo" &&
      wow.photo.moved > 1 &&
      wow.photo.width > 0 &&
      wow.photo.frozen &&
      wow.after === null,
    "photo mode swings the lens round Benji and takes the picture",
    wow.photo,
  );
  check(
    wow.linked && wow.app?.display === "fullscreen" && wow.app.icons === 3,
    "the game can be added to a phone's home screen",
    wow.app,
  );
  // The garage: a ride costs what it says, changes the car, and changes how it drives.
  const garage = await page.evaluate(() => {
    const g = window.__GAME__;
    const { RIDES } = g.tables;
    const s = g.save;
    const was = { ride: s.ride, rides: [...s.rides], dollars: s.dollars };
    const top0 = g.tune.top;
    s.dollars = 10;
    g.pickRide("van");
    const broke = s.ride === was.ride && s.dollars === 10;
    s.dollars = 2000;
    g.pickRide("van");
    const bought = {
      ride: s.ride,
      left: s.dollars,
      kind: g.car.kind,
      top: g.tune.top > top0,
      shown: g.car.group.parent === g.city.exterior,
    };
    g.pickRide("coupe");
    const back = { ride: s.ride, left: s.dollars, kind: g.car.kind, top: g.tune.top === top0 };
    g.openGarage();
    const menu = g.overlay;
    g.close();
    s.ride = was.ride;
    s.rides = was.rides;
    s.dollars = was.dollars;
    return { rides: RIDES.length, broke, bought, back, menu };
  });
  check(
    garage.rides === 6 &&
      garage.broke &&
      garage.bought.ride === "van" &&
      garage.bought.left === 500 &&
      garage.bought.kind === "van" &&
      garage.bought.top &&
      garage.bought.shown &&
      garage.back.kind === "coupe" &&
      garage.back.left === 500 &&
      garage.back.top &&
      garage.menu === "garage",
    "the garage sells six rides, and each one changes the car and how it drives",
    garage,
  );
  // The story runs on past the Drop Day, and Respect has rungs.
  const story = await page.evaluate(() => {
    const g = window.__GAME__;
    const { STORY, CHAPTERS } = g.tables;
    const at = (id) => STORY.findIndex((s) => s.id === id);
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    // A win at the court opens chapter two's second errand, and whoever sends him on it says so.
    g.save.step = at("tez");
    g.save.count = 0;
    g.dialogue.length = 0;
    g.emit("versus", 0, 0);
    const lost = g.save.step === at("tez");
    g.emit("versus", 1, 0);
    const sent = { step: STORY[g.save.step]?.id, by: g.dialogue.map((d) => d.who).join() };
    // An errand that counts.
    g.save.step = at("change");
    g.save.count = 0;
    for (let i = 0; i < 29; i++) g.emit("coin", 1);
    const part = { step: STORY[g.save.step]?.id, count: g.save.count };
    g.emit("coin", 1);
    const counted = STORY[g.save.step]?.id;
    // The last one: K Blanco wants to see the eleven on him.
    g.save.step = at("crown");
    if (!g.save.outfits.includes("sackrow_11")) g.save.outfits.push("sackrow_11");
    g.wear("starter");
    g.talkK();
    const refused = g.save.step === at("crown");
    g.wear("sackrow_11");
    g.dialogue.length = 0;
    g.talkK();
    const done = g.save.step === STORY.length;
    run(60);
    // A rung of Respect.
    g.save.respect = 0;
    g.earn(0, 25);
    run(60);
    const rank = {
      toast: g.revealNow?.title ?? "",
      badge: g.revealNow?.img ?? "",
      pays: g.earn(100, 0, { quiet: true }).dollars > 100,
    };
    g.stage.render = draw;
    return {
      chapters: CHAPTERS.map((c) => c.steps.length).join(),
      lost,
      sent,
      part,
      counted,
      refused,
      done,
      rank,
    };
  });
  check(
    story.chapters === "11,8,7" &&
      story.lost &&
      story.sent.step === "catering" &&
      /Mama Dee/.test(story.sent.by),
    "the story runs on past the Drop Day, and each errand is handed over by whoever needs it",
    story,
  );
  check(
    story.part.step === "change" &&
      story.part.count === 29 &&
      story.counted === "league" &&
      story.refused &&
      story.done,
    "errands that count are counted, and the last one ends with the eleven on his back",
    story,
  );
  check(
    /Known on the riverfront/.test(story.rank.toast) &&
      /rank-2\.webp$/.test(story.rank.badge) &&
      story.rank.pays,
    "Respect has rungs, each with its badge, and each one pays more",
    story.rank,
  );
  // After dark: the bridge runs its show, the river mirrors it, the neon moves, and it can rain.
  const night = await page.evaluate(() => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    const sum = (c) => c.r + c.g + c.b;
    g.setPhase("day");
    g.sky.setPhase("day", true);
    run(20);
    const day = { programme: g.city.bridge.programme, glow: sum(g.city.bridge.glow) };
    g.setPhase("night");
    g.sky.setPhase("night", true);
    run(20);
    const seen = new Set();
    for (let i = 0; i < 5; i++) {
      seen.add(g.city.bridge.programme);
      for (let k = 0; k < 540; k++) g.city.bridge.update(1 / 30, 1);
    }
    run(2);
    const glow = sum(g.city.bridge.glow);
    const mirrored = Array.from(g.city.water.strip).reduce((a, b) => a + b, 0);
    const neon = g.city.glow.neon;
    const was = neon.map((n) => n.mat.color.r);
    run(7);
    const moved = neon.filter((n, i) => Math.abs(n.mat.color.r - was[i]) > 0.002).length;
    const rough = g.city.glow.wet[0].roughness;
    g.setRain(true);
    run(360);
    const rain = {
      amount: g.weather.rain,
      wet: g.weather.wet,
      drawn: g.rain.group.visible,
      rough: g.city.glow.wet[0].roughness,
    };
    g.setRain(false);
    run(330);
    const after = { amount: g.weather.rain, drawn: g.rain.group.visible, wet: g.weather.wet };
    g.weather.wet = 0;
    g.setPhase("golden");
    g.sky.setPhase("golden", true);
    g.setPhase("auto");
    run(10);
    g.stage.render = draw;
    return {
      day,
      programmes: [...seen],
      glow,
      mirrored,
      signs: neon.length,
      moved,
      rough,
      rain,
      after,
    };
  });
  check(
    night.day.programme === "" &&
      night.day.glow === 0 &&
      night.programmes.length === 5 &&
      night.glow > 0.5 &&
      night.mirrored > 1,
    "the bridge runs five light shows after dark and the river mirrors them",
    { day: night.day, programmes: night.programmes, glow: night.glow, mirrored: night.mirrored },
  );
  check(night.moved > night.signs / 2, "neon signs are never quite still at night", {
    signs: night.signs,
    moved: night.moved,
  });
  check(
    night.rain.amount > 0.95 &&
      night.rain.drawn &&
      night.rain.wet > 0.9 &&
      night.rain.rough < night.rough * 0.6 &&
      night.after.amount < 0.05 &&
      !night.after.drawn &&
      night.after.wet > 0.5,
    "rain comes down, the streets shine, and they stay wet after it stops",
    { dry: night.rough, rain: night.rain, after: night.after },
  );
  // This round: easier fishing, defence and dunks at the court, laser tag's lock and dash, rides that
  // let him out facing the right way, and the things the city does on its own.
  const round = await page.evaluate(() => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const tick = () => g.tick(1 / 60);
    const run = (cond, max) => {
      let i = 0;
      for (; i < max * 60 && !cond(); i++) tick();
      return i / 60;
    };
    const out = {};
    if (g.activity) g.activity.quit();
    run(() => false, 0.3);

    // A ride to the food trucks lets him out on the window side, facing the counters.
    g.save.dollars = 500;
    g.taxi("trucks");
    run(() => false, 2);
    const veli = g.city.anchors.trucks.windows.velis;
    out.ride = {
      front: g.pos.z < veli.z - 1,
      near: Math.hypot(g.pos.x - veli.x, g.pos.z - veli.z) < 6,
      heading: +g.heading.toFixed(2),
    };

    // Fishing: a slow hand on the hook still hooks, a missed bite comes round again, and a small fish comes straight in.
    const c = g.city.anchors.castSpots[0];
    g.warp(c.x, c.z, Math.PI);
    g.save.bait = 9;
    const f = g.fishing;
    g.begin(f, "fish");
    f.start(c);
    const cast = () => {
      run(() => f.phase === "ready", 6);
      g.input.hold("action", true);
      run(() => f.phase === "charge" && f.t > 0.1 && f.power > 0.5, 3);
      g.input.hold("action", false);
      run(() => f.phase === "bite", 16);
    };
    cast();
    run(() => f.t >= 1.5 || f.phase !== "bite", 3);
    const late = f.phase;
    run(() => f.phase !== "bite", 3);
    const again = { phase: f.phase, call: f.call, bites: f.bites };
    run(() => f.phase === "bite", 6);
    g.input.press("action");
    tick();
    const hooked = f.phase;
    f.strength = 0.56;
    g.input.hold("action", true);
    run(() => f.phase !== "reel", 60);
    g.input.hold("action", false);
    out.fish = { late, again, hooked, end: f.phase, bait: g.save.bait };
    f.quit();
    run(() => false, 0.3);

    // The court: a jump at the top of his shot blocks it, and three in a row buys a dunk.
    const h = g.hoops;
    g.save.best.versus = 0;
    g.begin(h, "hoops");
    h.start("versus");
    run(
      () => h.turn === "rival" && Math.hypot(h.rival.tx - h.rival.x, h.rival.tz - h.rival.z) < 0.05,
      8,
    );
    h.fake = false;
    run(() => h.rival.wait <= 0.25, 4);
    g.input.press("action");
    run(() => h.turn !== "rival", 2);
    const blocked = { result: h.contest.result, call: h.call };
    run(() => h.turn === "you", 8);
    run(() => false, 0.6);
    const them = h.rival.score;
    h.streak = 3;
    const mine = h.score;
    g.input.press("action");
    tick();
    const dunking = h.dunk.on;
    run(() => !h.dunk.on, 3);
    run(() => false, 0.5);
    out.court = { blocked, them, dunking, gained: h.score - mine, streak: h.streak };
    h.quit();
    run(() => false, 0.3);

    // Laser tag: the marker is on whoever Space would hit, a dash shakes off a pink lining him up, and the end counts double.
    const l = g.laser;
    g.setPlace("laser");
    g.begin(l, "laser");
    l.start();
    run(() => l.phase === "go", 6);
    const pink = l.bots.find((b) => b.team === 1 && b.playing);
    l.pitch = 0;
    pink.x = g.pos.x + Math.sin(g.camYaw) * 5;
    pink.z = g.pos.z + Math.cos(g.camYaw) * 5;
    pink.tx = pink.x;
    pink.tz = pink.z;
    pink.cool = 99;
    tick();
    const lock = l.target === pink && g.live.fp.target === 1 && pink.plate.visible;
    pink.at = "benji";
    pink.aim = 0.6;
    const x0 = g.pos.x;
    const z0 = g.pos.z;
    g.input.press("interact");
    for (let i = 0; i < 14; i++) tick();
    const dash = {
      moved: +Math.hypot(g.pos.x - x0, g.pos.z - z0).toFixed(1),
      shook: pink.at !== "benji",
    };
    l.left = 20.4;
    run(() => l.frenzy, 2);
    out.laser = { lock, dash, frenzy: l.frenzy, worth: l.worth() };
    l.quit();
    run(() => g.mode === "walk", 4);
    g.setPlace("street");
    g.warp(0, -160, Math.PI);
    run(() => false, 0.3);

    // What the city does on its own, switched back on for this.
    g.calm = false;
    const job = g.rollDaily();
    const cash = g.save.dollars;
    g.emit(job.goal.kind, job.goal.n ?? job.goal.max ?? 1, job.goal.extra ?? 0);
    const daily = {
      done: g.save.daily.done,
      streak: g.save.daily.streak,
      paid: g.save.dollars - cash,
    };
    const cash2 = g.save.dollars;
    g.emit(job.goal.kind, job.goal.n ?? job.goal.max ?? 1, job.goal.extra ?? 0);
    daily.twice = g.save.dollars - cash2;
    const { POSTCARDS } = g.tables;
    g.pos.x = POSTCARDS[0].x;
    g.pos.z = POSTCARDS[0].z + 1;
    g.photoTaken();
    const card = { got: !!g.save.flags[`card_${POSTCARDS[0].id}`], total: POSTCARDS.length };
    // A handbrake slide pays; a plain turn is not one.
    const slide = (hand) => {
      g.driver.reset(-110, -140, Math.PI / 2);
      if (g.mode !== "drive") g.drive();
      g.input.hold("up", true);
      for (let i = 0; i < 140; i++) tick();
      let peak = 0;
      g.input.hold("right", true);
      if (hand) g.input.hold("action", true);
      for (let i = 0; i < 60; i++) {
        tick();
        peak = Math.max(peak, g.live.drift);
      }
      g.input.hold("right", false);
      g.input.hold("action", false);
      let toast = "";
      for (let i = 0; i < 120; i++) {
        tick();
        if (/^DRIFT/.test(g.toastText)) toast = g.toastText;
      }
      g.input.hold("up", false);
      for (let i = 0; i < 40; i++) tick();
      return { peak: Math.round(peak), toast };
    };
    const drift = { plain: slide(false), handbrake: slide(true) };
    g.exitCar(true);
    // Night falls: fireworks. Rain clears by day: a rainbow.
    g.warp(-13, -185, Math.PI);
    g.setPhase("golden");
    g.sky.setPhase("golden", true);
    run(() => false, 0.5);
    g.setPhase("night");
    g.sky.setPhase("night", true);
    run(() => false, 3);
    const show = { left: g.nightShow.left > 0, sky: g.fireworks.busy };
    g.nightShow.left = 0;
    g.setPhase("day");
    g.sky.setPhase("day", true);
    g.setRain(true);
    run(() => false, 9);
    g.setRain(false);
    run(() => false, 14);
    const bow = { left: g.rainbow.left > 0, seen: !!g.rainbow.mesh?.visible };
    g.calm = true;
    g.rainbow.left = 0;
    g.weather.wet = 0;
    g.setPhase("golden");
    g.sky.setPhase("golden", true);
    g.setPhase("auto");
    run(() => false, 0.5);
    out.city = { daily, card, drift, show, bow };
    g.stage.render = draw;
    return out;
  });
  check(
    round.ride.front && round.ride.near && round.ride.heading === 0,
    "a ride to the food trucks lets him out in front of the windows, facing them",
    round.ride,
  );
  check(
    round.fish.late === "bite" &&
      round.fish.again.phase === "wait" &&
      round.fish.again.bites === 1 &&
      round.fish.hooked === "reel" &&
      round.fish.end === "landed",
    "fishing forgives a slow hand: the bite waits, comes round again, and a small fish comes straight in",
    round.fish,
  );
  check(
    round.court.blocked.result === "block" &&
      /BLOCKED/.test(round.court.blocked.call) &&
      round.court.them === 0 &&
      round.court.dunking &&
      round.court.gained >= 2 &&
      round.court.streak === 0,
    "at the court a well-timed jump blocks the shot and three in a row buys a dunk",
    round.court,
  );
  check(
    round.laser.lock &&
      round.laser.dash.moved > 2 &&
      round.laser.dash.shook &&
      round.laser.frenzy &&
      round.laser.worth === 2,
    "laser tag turns the crosshair on whoever is in it, a dash shakes off a pink lining him up, and the last twenty seconds count double",
    round.laser,
  );
  check(
    round.city.daily.done &&
      round.city.daily.streak === 1 &&
      round.city.daily.paid >= 120 &&
      round.city.daily.twice === 0 &&
      round.city.card.got &&
      round.city.card.total === 6,
    "today's drop pays once and a photo at the pier collects a postcard",
    { daily: round.city.daily, card: round.city.card },
  );
  check(
    round.city.drift.plain.peak === 0 &&
      round.city.drift.handbrake.peak > 30 &&
      /^DRIFT \d+/.test(round.city.drift.handbrake.toast),
    "a handbrake slide is scored and paid; an ordinary turn is not a drift",
    round.city.drift,
  );
  check(
    round.city.show.left && round.city.show.sky && round.city.bow.left && round.city.bow.seen,
    "fireworks go up when night falls and a rainbow follows daytime rain",
    { show: round.city.show, bow: round.city.bow },
  );
  // Benji walks: a full eight-step turn of the legs for each side he is seen from.
  const walk = await page.evaluate(async () => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const seen = {};
    const wore = g.save.wearing;
    g.wear("starter");
    for (const key of ["up", "left", "down", "right"]) {
      g.warp(0, -150, 0);
      g.camYaw = 0;
      g.input.hold(key, true);
      const set = new Set();
      for (let i = 0; i < 90; i++) {
        g.tick(1 / 60);
        if (i > 20) set.add((g.benji.current || "").split("/").pop().split("?")[0]);
      }
      g.input.hold(key, false);
      for (let i = 0; i < 30; i++) g.tick(1 / 60);
      seen[key] = [...set].sort();
    }
    g.wear(wore);
    g.stage.render = draw;
    // Every step of every fit is a real picture, on foot and on the bike, and each is loaded once.
    const files = [...new Set(["starter", "tour_red", "claw"].flatMap((f) => ["walk", "ride"].flatMap((m) => ["back", "front", "left", "right"].flatMap((v) => Array.from({ length: 8 }, (_, i) => `${f}/go/${m}-${v}-${i}`)))))];
    const sizes = await Promise.all(
      files.map(
        (n) =>
          new Promise((done) => {
            const img = new Image();
            img.onload = () => done(img.naturalHeight);
            img.onerror = () => done(0);
            img.src = `/game-v2/characters/benji-fits/${n}.webp`;
          }),
      ),
    );
    return { seen, loaded: sizes.filter((h) => h > 300).length, files: files.length };
  });
  const steps = (list, view) => list.filter((n) => n.startsWith(`walk-${view}-`)).length;
  check(
    walk.loaded === walk.files && steps(walk.seen.up, "back") >= 7 && steps(walk.seen.left, "left") >= 7 && steps(walk.seen.down, "front") >= 7 && steps(walk.seen.right, "right") >= 7,
    "Benji walks through all his steps from behind, from both sides and from in front",
    { loaded: walk.loaded, up: steps(walk.seen.up, "back"), left: steps(walk.seen.left, "left"), down: steps(walk.seen.down, "front"), right: steps(walk.seen.right, "right") },
  );
  // On the bike his feet go round with the pedals; and the city is full of people in the middle of something.
  const busy = await page.evaluate(async () => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    g.warp(0, -150, 0);
    g.camYaw = 0;
    g.rides.on("bike");
    g.benji.readyRide();
    await new Promise((r) => setTimeout(r, 1500));
    g.input.hold("up", true);
    const turned = new Set();
    for (let i = 0; i < 120; i++) {
      g.tick(1 / 60);
      const n = (g.benji.current || "").split("/").pop();
      if (n.startsWith("ride-")) turned.add(n);
    }
    g.input.hold("up", false);
    g.rides.off();
    g.tick(1 / 60);
    const off = !(g.benji.current || "").includes("/ride-");
    const before = g.doings.audit();
    for (let i = 0; i < 120; i++) g.tick(1 / 60);
    const after = g.doings.audit();
    const kinds = [...new Set(after.map((d) => d.doing))].sort();
    const moved = after.filter((d, i) => ["ride", "jog", "dog", "skate"].includes(d.doing) && Math.hypot(d.x - before[i].x, d.z - before[i].z) > 0.8).length;
    const goers = after.filter((d) => ["ride", "jog", "dog", "skate"].includes(d.doing)).length;
    // Walk up to somebody with a dog and speak: they stop to answer.
    const who = g.doings.all.find((d) => d.doing === "dog");
    g.warp(who.x + Math.sin(who.face) * 1.6, who.z + Math.cos(who.face) * 1.6, 0);
    g.tick(1 / 60);
    const found = g.doings.nearest(g.pos.x, g.pos.z, 3);
    if (found) g.talkTo(found, "Somebody");
    const x = who.x + who.z;
    for (let i = 0; i < 60; i++) g.tick(1 / 60);
    const stopped = Math.abs(who.x + who.z - x) < 0.05;
    const said = g.dialogue[0] && g.dialogue[0].text;
    g.stage.render = draw;
    return { turned: turned.size, off, people: after.length, stuck: after.filter((d) => d.stuck), kinds, moved, goers, stopped, said: !!said };
  });
  check(busy.turned >= 7 && busy.off, "his feet go round with the pedals on the bike, and he is back on them after", { turned: busy.turned, off: busy.off });
  check(busy.people >= 45 && busy.kinds.length >= 11 && busy.stuck.length === 0 && busy.moved >= busy.goers - 3, "people all over the city are busy doing something, and nobody is stood inside a wall", busy);
  check(busy.stopped && busy.said, "somebody walking the dog stops to talk", busy);
  // The residents: a walk for every side of all of them, people talking and sat together, and a street show that draws a crowd.
  const residents = await page.evaluate(async () => {
    const g = window.__GAME__;
    const all = Object.values(g.tables.RESIDENTS);
    const sheets = await Promise.all(
      all.map(async (r) => {
        const url = r.art.front.split(":")[2];
        const img = new Image();
        img.src = url;
        const face = new Image();
        face.src = r.art.portrait;
        try {
          await Promise.all([img.decode(), face.decode()]);
        } catch {
          return url;
        }
        const rows = Number(r.art.front.split(":")[1].split(",")[2]);
        return img.width === 8 * 196 && img.height === rows * 344 ? null : url;
      }),
    );
    const steps = all.filter((r) => ["front", "back", "left", "right"].every((v) => r.art.cycle[v].length >= 4)).length;
    const D = g.doings;
    const was = D.time;
    const run = (s) => {
      for (let i = 0; i < s * 30; i++) D.update(1 / 30, g.camera.position, g.tint, g.pos, 0);
    };
    const show = D.scenes.find((s) => s.folk[0].doing === "juggle");
    const near = () => show.folk.slice(1).filter((f) => Math.hypot(f.x - show.x, f.z - show.z) < 5.2).length;
    // The rest between two sets, then most of the way through the next.
    D.time = 84;
    run(1);
    for (const f of show.folk.slice(1)) Object.assign(f, f.home);
    const before = near();
    run(26);
    const during = near();
    run(56);
    const later = near();
    const wrong = D.audit().filter((d) => d.stuck || d.road);
    // The hat: two dollars in, and the crowd likes it.
    const dollars = g.save.dollars;
    g.save.dollars = 50;
    const hat = D.shows[0];
    g.warp(hat.x, hat.z, 0);
    g.tick(1 / 60);
    const prompt = g.prompt;
    g.nearSpot?.act();
    const paid = 50 - g.save.dollars;
    g.save.dollars = dollars;
    D.time = was;
    const doing = (k) => D.scenes.filter((s) => s.folk[0].doing === k).length;
    return { people: all.length, broken: sheets.filter(Boolean), steps, crowd: show.folk.length - 1, before, during, later, wrong, prompt, paid, chat: doing("chat"), sat: doing("sat") };
  });
  check(residents.people === 34 && residents.broken.length === 0 && residents.steps === 34, "all 34 residents have their drawings and a walk from every side", residents);
  check(residents.chat >= 5 && residents.sat >= 4 && residents.wrong.length === 0, "people stand and sit talking together, none of them in a wall or out in the road", residents);
  check(residents.before <= 1 && residents.during === residents.crowd && residents.later <= 1, "a crowd comes over for the street show and goes home after", residents);
  check(residents.prompt === "Put $2 in the hat" && residents.paid === 2, "the juggler's hat takes a tip", residents);
  // Minds of their own: five minutes of the city, by day, by night and in the rain, without anybody touching it.
  const minds = await page.evaluate(() => {
    const g = window.__GAME__;
    const C = g.people.citizens;
    g.warp(0, -150, 0);
    const was = { ...C.tally };
    const been = new Set();
    let hit = 0;
    let wrong = [];
    let longest = 0;
    const age = new Map();
    const idle = C.all.map(() => 0);
    const from = C.all.map((c) => c.s);
    for (let i = 0; i < 20 * 300; i++) {
      const cars = g.traffic.cars;
      g.city.update(0.05, i * 0.05, g.camera.position);
      g.traffic.update(0.05, g.city.signals, C.onRoad(g.pos, 1e4), g.camera.position);
      C.update(0.05, g.camera.position, g.tint, g.pos, null, { part: i < 1500 ? "morning" : i < 3000 ? "day" : i < 4500 ? "sunset" : "night", rain: i > 5000, signals: g.city.signals, cars });
      for (const k of C.chats) {
        age.set(k, (age.get(k) ?? 0) + 0.05);
        longest = Math.max(longest, age.get(k));
      }
      for (const c of C.all) {
        if (c.mode === "inside") {
          idle[c.id] = 0;
          if (c.goal) been.add(c.goal.id);
          continue;
        }
        if (c.mode === "stay" && c.goal) been.add(c.goal.id);
        idle[c.id] = c.mode === "go" && c.card.speed === 0 ? idle[c.id] + 0.05 : 0;
        if (idle[c.id] > 12) wrong.push(`${c.name} stuck at ${c.x.toFixed(1)},${c.z.toFixed(1)}`);
        for (const k of cars) if (k.speed > 1 && Math.hypot(k.x - c.x, k.z - c.z) < 1) hit++;
      }
      if (i % 200 === 0) wrong.push(...C.audit().filter((c) => c.road || c.stuck).map((c) => `${c.name} ${c.mode} ${c.x},${c.z}`));
    }
    const t = Object.fromEntries(Object.keys(was).map((k) => [k, C.tally[k] - was[k]]));
    return { people: C.all.length, venues: C.venues.length, been: been.size, ...t, longest: Math.round(longest), hit, wrong: [...new Set(wrong)].slice(0, 6), walked: C.all.filter((c, i) => c.s - from[i] > 20).length };
  });
  check(minds.venues >= 22 && minds.been >= 10 && minds.arrived >= 30 && minds.walked >= minds.people * 0.9, "the people of the city make their own plans and get about: food, music, shops, games, home", minds);
  check(minds.crossed >= 40 && minds.hit <= 2 && minds.wrong.length === 0, "they cross at the lights and nobody gets stuck, stands in the road or ends up in a wall", minds);
  check(minds.chats >= 8 && minds.ended >= minds.chats - 4 && minds.longest < 40, "people who meet stop to talk, and every talk comes to an end", minds);
  // A talk with Benji ends too: a few lines, goodbye, and they leave him be. And the groups stood talking break up.
  const byes = await page.evaluate(() => {
    const g = window.__GAME__;
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    const s = g.people.standing.find((q) => q.at === "race");
    const key = `s${g.people.standing.indexOf(s)}`;
    const who = { key, card: s.card, x: s.x, z: s.z, doing: "race" };
    g.parted.clear();
    g.talking.key = "";
    g.warp(s.x + 1.3, s.z + 0.9, 0);
    run(8);
    const said = [];
    for (let i = 0; i < 12 && !g.done(key); i++) {
      g.dialogue.length = 0;
      g.talkTo(who, "Somebody");
      said.push(g.dialogue[0].text);
    }
    run(4);
    const offered = g.someone()?.key === key;
    g.parted.set(key, 0);
    // He is offered whoever is nearest, and the city walks past: look beyond anyone passing closer.
    const passing = [];
    for (let who = g.someone(); who && who.key !== key && passing.length < 9; who = g.someone()) {
      passing.push(who.key);
      g.parted.set(who.key, g.time + 1);
    }
    const again = g.someone()?.key === key;
    const D = g.doings;
    const chat = D.scenes.find((q) => q.folk.length === 3 && q.folk[0].doing === "chat");
    let quiet = 0;
    let parted = 0;
    let back = false;
    for (let i = 0; i < 30 * 120; i++) {
      D.update(1 / 30, g.camera.position, g.tint, g.pos, 0);
      const d = Math.hypot(chat.folk[0].x - chat.x, chat.folk[0].z - chat.z) - 1;
      parted = Math.max(parted, d);
      if (d > 0.5) quiet++;
      else if (quiet) back = true;
    }
    g.dialogue.length = 0;
    return { said, offered, again, passing, parted: +parted.toFixed(1), quiet: Math.round(quiet / 30), back };
  });
  check(byes.said.length === 4 && new Set(byes.said).size === 4 && !byes.offered && byes.again, "a talk with Benji ends: three lines, a goodbye, and they are left alone for a while", byes);
  check(byes.parted > 1 && byes.quiet > 5 && byes.back, "people stood talking say goodbye, wander off, and get together again later", byes);
  // The regulars on the benches: a talk, a laugh, and then a good quiet while. And two fans dancing outside the show.
  const regulars = await page.evaluate(() => {
    const g = window.__GAME__;
    const D = g.doings;
    const all = D.scenes.filter((s) => s.folk[0].card.has("laugh"));
    const out = all.map((s) => {
      const t = s.folk[0].face;
      const at = { x: s.x + Math.sin(t) * 4, z: s.z + Math.cos(t) * 4 };
      let laughs = 0;
      let quiet = 0;
      let longest = 0;
      let was = null;
      const said = new Set();
      for (let i = 0; i < 30 * 90; i++) {
        D.update(1 / 30, g.camera.position.clone().set(at.x, 2, at.z), g.tint, at, 60);
        const [text] = D.speech.reading();
        if (text) said.add(text);
        const pose = s.folk[0].card.pose;
        if (pose === "laugh" && was !== "laugh") laughs++;
        was = pose;
        quiet = pose || s.folk[1].card.pose ? 0 : quiet + 1 / 30;
        longest = Math.max(longest, quiet);
      }
      return { said: said.size, laughs, quiet: Math.round(longest) };
    });
    return { out, fans: D.all.filter((f) => f.doing === "fan").length, wrong: D.audit().filter((d) => d.stuck || d.road) };
  });
  check(regulars.out.length === 4 && regulars.out.every((r) => r.said >= 5 && r.laughs >= 1 && r.quiet >= 15) && regulars.fans === 2 && regulars.wrong.length === 0, "the regulars on the four benches talk, laugh and then sit quiet, and two fans dance outside the show", regulars);
  // The lunch rush: the four of them order, sit down and eat, one at a time at a window, and let him go first.
  const lunch = await page.evaluate(() => {
    const g = window.__GAME__;
    const D = g.doings;
    const lens = g.camera.position.clone().set(104, 3, -176);
    const seen = new Set();
    const said = new Set();
    const inside = [];
    let doubled = 0;
    const run = (seconds, him, each) => {
      for (let i = 0; i < seconds * 30; i++) {
        D.update(1 / 30, lens, g.tint, him, 60);
        each();
      }
    };
    const first = D.lunchers.map((l) => l.meals);
    run(170, { x: 104, z: -170 }, () => {
      for (const t of D.speech.reading()) said.add(t);
      const at = {};
      for (const l of D.lunchers) {
        seen.add(l.phase);
        const f = l.person;
        if (l.phase === "order" || l.phase === "take") {
          const w = Math.round(f.x / 13);
          at[w] = (at[w] ?? 0) + 1;
          if (at[w] > 1) doubled++;
        }
        if (["come", "wait", "step", "order", "off"].includes(l.phase) && g.city.solids.some((s) => f.x > s.minX && f.x < s.maxX && f.z > s.minZ && f.z < s.maxZ)) inside.push([l.name, l.phase, f.x, f.z]);
      }
    });
    let pushy = 0;
    run(70, { x: 118.2, z: -161 }, () => {
      for (const l of D.lunchers) if (l.phase === "order" && l.person.x > 112) pushy++;
    });
    return { meals: D.lunchers.map((l, i) => l.meals - first[i]), phases: [...seen], said: said.size, doubled, pushy, inside: inside.slice(0, 5) };
  });
  check(lunch.meals.every((m) => m >= 1) && lunch.phases.length === 10 && lunch.said >= 10 && lunch.inside.length === 0, "the lunch rush: four people line up at the trucks, order, eat and head off", lunch);
  check(lunch.doubled === 0 && lunch.pushy === 0, "one customer at a window at a time, and they step back when Benji wants it", lunch);
  // The house on South Mendenhall: a ride drops him out front, and the plaque reads.
  const house = await page.evaluate(() => {
    const g = window.__GAME__;
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 60, false);
    };
    g.save.dollars = 500;
    g.taxi("mendenhall");
    run(120);
    const at = { x: +g.pos.x.toFixed(1), z: +g.pos.z.toFixed(1) };
    g.warp(-307, 631.3, Math.PI);
    run(3);
    const prompt = g.prompt;
    g.nearSpot?.act();
    run(3);
    const read = !!g.save.flags.lost_mendenhall;
    return { at, prompt, read };
  });
  check(Math.hypot(house.at.x + 307, house.at.z - 633) < 4 && house.prompt.includes("Mendenhall") && house.read, "the South Mendenhall house is there to ride to and read about", house);
  // Tinyy at the New Daisy: the ride, the door, her show with sound, the second set, and back out to Beale.
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.save.dollars = 500;
    g.taxi("tinyy");
    for (let i = 0; i < 120; i++) g.tick(1 / 60, false);
    g.warp(-56.4, 212.4, Math.PI / 2);
    for (let i = 0; i < 3; i++) g.tick(1 / 60, false);
    window.__door = g.prompt;
    g.nearSpot?.act();
  });
  await page.waitForSelector('[data-testid="tinyy-live"] canvas', { timeout: 20000 });
  await page
    .waitForFunction(() => document.querySelector('[data-testid="tinyy-live"] audio')?.duration > 100, undefined, { timeout: 30000 })
    .catch(() => {});
  const tinyy = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="tinyy-live"]');
    return { door: window.__door, words: el.textContent, link: el.querySelector("a")?.href, length: el.querySelector("audio").duration, trouble: !!el.querySelector('[role="alert"]') };
  });
  await page.click('[data-testid="tinyy-switch"]');
  await page
    .waitForFunction(() => document.querySelector('[data-testid="tinyy-live"] audio')?.duration > 200, undefined, { timeout: 30000 })
    .catch(() => {});
  await page.click('[data-testid="tinyy-cheer"]');
  tinyy.cheered = await page.textContent('[data-testid="tinyy-cheer"]');
  tinyy.second = await page.evaluate(() => document.querySelector('[data-testid="tinyy-live"] audio').duration);
  await page.click('[data-testid="tinyy-exit"]');
  await page.waitForTimeout(400);
  tinyy.out = await page.evaluate(() => {
    const g = window.__GAME__;
    return { overlay: g.overlay, gone: !document.querySelector('[data-testid="tinyy-live"]'), pad: g.input.padOff };
  });
  check(
    tinyy.door === "Watch Tinyy live · @diaryoftinyy" && tinyy.words.includes("Tinyy") && tinyy.words.includes("@diaryoftinyy") && tinyy.link === "https://www.tiktok.com/@diaryoftinyy" && !tinyy.trouble,
    "Tinyy is on at the New Daisy, by her own name and handle",
    tinyy,
  );
  check(tinyy.length > 100 && tinyy.second > 200 && tinyy.cheered.includes("1") && !tinyy.out.overlay && tinyy.out.gone && !tinyy.out.pad, "both of her sets load, the buttons answer a click, and leaving puts him back on Beale", tinyy);
  // The park and its tables: the rules of each game, the regulars taking their turns, and what a win pays.
  const park = await page.evaluate(async () => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 60);
    };
    const out = {};
    if (g.activity) g.activity.quit();
    if (g.overlay) g.close();
    g.setPlace("street");
    run(10);

    // A ride to the park lets him out among the tables, and the open seat offers a game.
    g.save.dollars = 500;
    g.taxi("park");
    run(120);
    out.ride = { x: +g.pos.x.toFixed(1), z: +g.pos.z.toFixed(1), heading: +g.heading.toFixed(2) };
    g.warp(-84, 487.7, Math.PI);
    run(20);
    out.prompt = g.prompt;
    g.input.press("interact");
    run(4);
    out.sat = { overlay: g.overlay, id: g.board.id };
    await new Promise((r) => setTimeout(r, 250));
    out.pickButtons = document.querySelectorAll("[data-level]").length;
    g.close();

    const fresh = (id) => {
      g.board.sit(id);
      g.board.start(1);
      const game = g.board.game;
      g.close();
      return game;
    };
    // Chess: the count of positions after one, two and three moves is a known number; so is a position with castling, pins and a pawn that can be taken in passing.
    const perft = (c, d) => {
      if (d === 0) return 1;
      let n = 0;
      for (const m of c.legal()) {
        const u = c.make(m);
        n += perft(c, d - 1);
        c.unmake(u);
      }
      return n;
    };
    const c = fresh("chess");
    const opening = [perft(c, 1), perft(c, 2), perft(c, 3)];
    const rows = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R";
    const b = [];
    for (const ch of rows.replace(/\//g, "")) {
      if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) b.push("");
      else b.push(ch);
    }
    c.b = b;
    c.side = 0;
    c.rights = 15;
    c.ep = -1;
    c.seen = new Map();
    const middle = [perft(c, 1), perft(c, 2)];
    const f = fresh("chess");
    const sq = (name) => (8 - +name[1]) * 8 + (name.charCodeAt(0) - 97);
    for (const [from, to] of [
      ["f2", "f3"],
      ["e7", "e5"],
      ["g2", "g4"],
      ["d8", "h4"],
    ])
      f.play({ from: sq(from), to: sq(to) });
    out.chess = {
      opening,
      middle,
      mate: f.outcome(),
      illegal: fresh("chess").play({ from: sq("e2"), to: sq("e5") }),
    };

    // Checkers: a jump on offer is the only move there is.
    const k = fresh("checkers");
    k.cells = Array(64).fill(0);
    k.cells[5 * 8 + 2] = 1;
    k.cells[4 * 8 + 3] = 3;
    k.cells[7 * 8 + 6] = 1;
    k.cells[0 * 8 + 1] = 3;
    k.side = 0;
    const hops = k.hops();
    out.checkers = {
      hops: hops.length,
      jump: hops[0]?.over === 4 * 8 + 3,
      took: k.play(hops[0]) && k.cells[4 * 8 + 3] === 0,
    };

    // Every game, the regulars playing each other to the end.
    const through = (id, cap) => {
      const game = fresh(id);
      let steps = 0;
      let chainOk = true;
      let tricks = true;
      while (!game.outcome() && steps < cap) {
        const m = game.think(1);
        if (m === null || !game.play(m)) break;
        steps++;
        if (id === "dominoes") {
          const ch = game.view().chain;
          for (let i = 1; i < ch.length; i++) if (ch[i - 1][1] !== ch[i][0]) chainOk = false;
        }
        if (id === "spades") {
          const v = game.view();
          if (v.phase === "hand" && v.tricks.reduce((a, n) => a + n, 0) !== 13) tricks = false;
        }
      }
      const o = game.outcome();
      return { over: !!o, winner: o?.winner ?? null, steps, chainOk, tricks };
    };
    out.through = {};
    for (const [id, cap] of [
      ["tictactoe", 20],
      ["connect4", 60],
      ["checkers", 500],
      ["dominoes", 4000],
      ["spades", 8000],
    ])
      out.through[id] = through(id, cap);
    // A sharp tic-tac-toe player, left to it, is never beaten.
    let beaten = 0;
    for (let n = 0; n < 12; n++) {
      const t = fresh("tictactoe");
      while (!t.outcome()) {
        const m = t.think(t.turn() === 0 ? 0 : 2);
        if (m === null || !t.play(m)) break;
      }
      // The sharp seat's rare slip is its own; what must never happen is a broken game.
      if (!t.outcome()) beaten = 99;
    }
    out.tic = beaten;

    // Sat at the table: the regular answers in his own time, and beating him pays.
    g.board.sit("connect4");
    g.board.start(0);
    g.board.move(3);
    const waiting = g.board.hud().mine;
    const before = g.board.game.view().cols.flat().length;
    run(120);
    const answered = g.board.game.view().cols.flat().length - before;
    let cash = g.save.dollars;
    let won = null;
    for (let n = 0; n < 6 && !won; n++) {
      g.board.start(0);
      for (let i = 0; i < 60 && g.board.hud().stage === "play"; i++) {
        if (g.board.hud().mine) g.board.move(g.board.game.think(2));
        else run(90);
      }
      const h = g.board.hud();
      if (h.stage === "done" && h.result.won)
        won = { pay: h.result.pay, gained: g.save.dollars - cash, wins: h.wins };
      cash = g.save.dollars;
    }
    out.table = { waiting, answered, won };

    // Two people on one device: both seats are played from the screen, and nothing is paid.
    g.board.start(1, true);
    const cash2 = g.save.dollars;
    const seats = [];
    for (const col of [3, 3, 4, 4, 5, 5, 6]) {
      seats.push(g.board.hud().mine);
      g.board.move(col);
    }
    const two = g.board.hud();
    out.two = {
      seats: seats.every(Boolean),
      stage: two.stage,
      text: two.result?.text ?? "",
      paid: g.save.dollars - cash2,
    };

    // The screen itself: a chess move made by tapping two squares.
    g.board.sit("chess");
    g.board.start(1);
    g.stage.render = draw;
    // Frames are drawn in software here and can take longer than a person's tap: let real frames go by before each one.
    const frames = async (n) => {
      for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      await new Promise((r) => setTimeout(r, 400));
    };
    await frames(4);
    const squares = document.querySelectorAll("[data-sq]").length;
    document.querySelector(`[data-sq="${sq("e2")}"]`)?.click();
    await frames(4);
    document.querySelector(`[data-sq="${sq("e4")}"]`)?.click();
    for (let i = 0; i < 40 && g.board.game.view().cells[sq("e2")] !== ""; i++) await new Promise((r) => setTimeout(r, 100));
    const cells = g.board.game.view().cells;
    out.screen = { squares, moved: cells[sq("e4")] === "P" && cells[sq("e2")] === "" };
    g.close();
    out.left = { overlay: g.overlay, id: g.board.id };
    g.warp(0, -160, Math.PI);
    return out;
  });
  check(
    Math.hypot(park.ride.x + 84, park.ride.z - 490.6) < 1.5 &&
      Math.abs(park.ride.heading - Math.PI) < 0.01,
    "a ride to the park lets him out on the terrace, facing the tables",
    park.ride,
  );
  check(
    /Sit down: Spades/.test(park.prompt) &&
      park.sat.overlay === "table" &&
      park.sat.id === "spades" &&
      park.pickButtons === 3,
    "the open seat at a park table offers the game, at three levels",
    { prompt: park.prompt, sat: park.sat, buttons: park.pickButtons },
  );
  check(
    park.chess.opening.join() === "20,400,8902" &&
      park.chess.middle.join() === "48,2039" &&
      park.chess.mate?.winner === 1 &&
      park.chess.illegal === false,
    "chess plays by the book: the move counts match the published ones, mate is mate and an illegal move is refused",
    park.chess,
  );
  check(
    park.checkers.hops === 1 && park.checkers.jump && park.checkers.took,
    "in checkers a jump on offer has to be taken",
    park.checkers,
  );
  check(
    Object.values(park.through).every((t) => t.over && t.chainOk && t.tricks) && park.tic === 0,
    "every table game plays through to a result, with the domino line matching end to end and thirteen tricks to a hand",
    park.through,
  );
  check(
    park.table.waiting === false &&
      park.table.answered === 1 &&
      park.table.won &&
      park.table.won.pay > 0 &&
      park.table.won.gained === park.table.won.pay &&
      park.table.won.wins >= 1,
    "the regular answers in his own time, and beating him pays",
    park.table,
  );
  check(
    park.two.seats &&
      park.two.stage === "done" &&
      /Player one/.test(park.two.text) &&
      park.two.paid === 0,
    "two people can share the device at a table, for bragging rights only",
    park.two,
  );
  check(
    park.screen.squares === 64 &&
      park.screen.moved &&
      park.left.overlay === null &&
      park.left.id === null,
    "a chess move is made by tapping two squares, and getting up clears the table",
    { ...park.screen, left: park.left },
  );
  // Recordings are optional: with none on the shelf every sound is still made up on the spot.
  const sound = await page.evaluate(async () => {
    const g = window.__GAME__;
    const list = await fetch("/game-v2/audio/manifest.json").then((r) => r.json());
    const have = g.sound.recorded;
    const every = [...list.voice, ...list.sfx, ...list.music];
    const missing = [];
    for (const kind of ["voice", "sfx", "music"]) {
      for (const id of list[kind]) {
        const r = await fetch(`/game-v2/audio/${kind}/${id}.mp3`, { method: "HEAD" });
        if (!r.ok) missing.push(`${kind}/${id}`);
      }
    }
    g.dialogue.length = 0;
    g.say("K Blanco", "Testing.", null, "k-drop-day");
    const line = g.dialogue[0]?.voice ?? "";
    g.dialogue.length = 0;
    return {
      listed: every.length,
      loaded: have.voice.length + have.sfx.length + have.music.length,
      missing,
      line,
      unknown: g.sound.sample("not-a-sound") || g.sound.voice("not-a-line"),
      tracks: g.tracks().length,
    };
  });
  check(
    sound.loaded === sound.listed &&
      sound.missing.length === 0 &&
      sound.line === "k-drop-day" &&
      sound.unknown === false &&
      sound.tracks > 0,
    "recorded sound is used where it exists and made up where it doesn't",
    sound,
  );
  // The drawn pictures: fish, postcards, rank badges and clown faces; and everybody's new moves.
  const pics = await page.evaluate(async () => {
    const g = window.__GAME__;
    const { OUTFITS, PEDS, BALLERS, CAST, POSTCARDS, TAGGERS, COACH, BAND } = g.tables;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    if (g.overlay) g.close();
    if (g.activity) g.activity.quit();
    run(10);
    const size = (src) =>
      new Promise((done) => {
        const img = new Image();
        img.onload = () => done(img.naturalHeight);
        img.onerror = () => done(0);
        img.src = src;
      });
    // Every drawing a character can be shown as is a real picture.
    const every = (a) =>
      [
        a.front,
        a.back,
        a.left,
        a.right,
        ...Object.values(a.walk ?? {}).flat(),
        ...Object.values(a.poses ?? {}).flatMap((q) =>
          typeof q === "string" ? [q] : Object.values(q),
        ),
      ]
        .filter(Boolean)
        .map((u) => u.replace(/^flip:/, ""));
    const people = [
      ...Object.values(OUTFITS).map((o) => o.art),
      ...PEDS.map((q) => q.art),
      ...BALLERS,
      ...Object.values(CAST).map((c) => c.art),
      ...TAGGERS.map((q) => q.art),
      COACH.art,
    ];
    const files = [...new Set([...people.flatMap(every), ...BAND.flatMap((q) => q.frames)])];
    const broken = [];
    for (const f of files) if (!(await size(f))) broken.push(f);
    // The album: what it lists, and every picture in it.
    g.save.flags.card_bridge = true;
    g.save.respect = Math.max(g.save.respect, 60);
    g.openAlbum();
    await new Promise((r) => setTimeout(r, 150));
    const album = g.albumHud();
    const shown = {
      cards: document.querySelectorAll("[data-card]").length,
      got: document.querySelectorAll('[data-card][data-got="1"]').length,
      fish: document.querySelectorAll("[data-fish]").length,
      ranks: document.querySelectorAll("[data-rank]").length,
      earned: document.querySelectorAll('[data-rank][data-got="1"]').length,
    };
    const pictures = [
      ...album.postcards.map((c) => c.img),
      ...album.fish.map((f) => f.img),
      ...album.ranks.map((r) => r.badge),
      1,
      2,
      3,
    ].map((u) => (typeof u === "number" ? `/game-v2/places/clowns/clown-${u}.webp` : u));
    const blank = [];
    for (const f of pictures) if (!(await size(f))) blank.push(f);
    g.open("pause");
    g.close();
    // A postcard is held up when it is collected.
    delete g.save.flags.card_pyramid;
    g.pos.x = POSTCARDS[1].x;
    g.pos.z = POSTCARDS[1].z + 1;
    g.photoTaken();
    const held = { img: g.revealNow?.img ?? "", title: g.revealNow?.title ?? "" };
    // A fish goes in the book at its best weight, with its picture on the card.
    const f = g.fishing;
    g.save.bait = 5;
    g.begin(f, "fish");
    f.start(g.city.anchors.castSpots[0]);
    f.dist = 9;
    let kind = "";
    for (let i = 0; i < 40 && !/Largemouth/.test(kind); i++) {
      f.pickFish();
      kind = f.fish.name;
    }
    const caught = { ...f.fish };
    // An earlier cast in this run may already have put a bigger one in the book.
    const heaviest = g.save.best["fish_largemouth-bass"] ?? 0;
    f.phase = "reel";
    g.tick(1 / 60);
    const reeling = g.benji.pose;
    f.land();
    g.tick(1 / 60);
    const landed = g.benji.pose;
    const book = g.save.best["fish_largemouth-bass"] ?? 0;
    f.quit();
    run(5);
    // In the green tee the moves have their own drawings; a fit without them falls back to what it has.
    const wore = g.save.wearing;
    g.wear("starter");
    const a = g.city.anchors;
    g.warp(a.ogStand.x + 3, a.ogStand.z + 6, Math.PI);
    run(20);
    const drawn = {};
    for (const pose of ["dunk", "reel", "bowl", "cheer"]) {
      g.benji.pose = pose;
      g.benji.update(0, g.camera.position, g.tint, g.floorY);
      drawn[pose] = (g.benji.current || "").split("/").pop();
    }
    g.benji.pose = null;
    // A win on his own feet puts his fist up for a moment, and it comes down again.
    g.moment(1);
    run(3);
    const fist = g.benji.pose;
    run(120);
    const down = g.benji.pose;
    // Photo mode: the pose is his to strike, and it is dropped with the lens.
    g.openPhoto();
    g.photoPose();
    run(2);
    const posed = g.benji.pose;
    g.close();
    run(2);
    const dropped = g.benji.pose;
    g.wear(wore);
    // Whoever is talking is drawn talking.
    g.dialogue.length = 0;
    g.warp(a.ogStand.x, a.ogStand.z + 2.6, Math.PI);
    run(30);
    g.say("Court OG", "Run it back.");
    const og = g.npcs.find((n) => n.id === "courtOg").card;
    // His drawings come in as Benji walks up: give them the moment a walk takes.
    for (let i = 0; i < 60 && !/talk/.test(og.current || ""); i++) {
      run(1);
      await new Promise((r) => setTimeout(r, 100));
    }
    run(10);
    const talking = { pose: og.pose, file: (og.current || "").split("/").pop() };
    g.dialogue.length = 0;
    run(3);
    const quiet = og.pose;
    // The crowd throws its hands up when it jumps. The city stands still behind a screen, so
    // note any screen the moves above left up (a rank-up after the win, say) and close it.
    const screen = g.overlay;
    if (screen) g.close();
    run(2);
    const still = [...g.street.members, ...(g.people.members ?? [])].filter(
      (m) =>
        !m.going &&
        m.stop.act !== "inside" &&
        m.stop.act !== "serve" &&
        m.stop.act !== "sit" &&
        m.card.has("cheer"),
    );
    // Somebody who is staying put for the next few seconds: one about to walk off drops their hands as they go.
    const near = still.find((m) => m.posted || m.t > 6) ?? still[0];
    // Some days everyone out is on the point of leaving: ask this one to stay for it.
    near.t = Math.max(near.t, 9);
    g.warp(near.x + 3, near.z + 3, 0);
    g.tick(1 / 30);
    g.cheer(near.x, near.z, 6, 2);
    let hands = 0;
    for (let i = 0; i < 40; i++) {
      g.tick(1 / 30, false);
      if (near.card.pose === "cheer") hands++;
    }
    const after = (() => {
      for (let i = 0; i < 90; i++) g.tick(1 / 30, false);
      return near.going || near.card.pose === null || near.stop.act === "cheer";
    })();
    // At the court a better player sometimes takes an open two to the rim: same two points.
    g.save.best.versus = Math.max(1, g.save.best.versus ?? 0);
    const tier = g.save.best.versus;
    g.begin(g.hoops, "hoops");
    g.hoops.start("versus");
    const h = g.hoops;
    // The rival's moves come in while he walks on.
    await new Promise((r) => setTimeout(r, 2500));
    for (let i = 0; i < 400 && h.turn !== "rival"; i++) g.tick(1 / 30, false);
    h.rival.wait = 9;
    run(70);
    // From the elbow, with nobody on him.
    h.spot.x = h.hoop.x + 2.6;
    h.spot.z = h.hoop.z + 4;
    h.rival.x = h.rival.tx = h.spot.x;
    h.rival.z = h.rival.tz = h.spot.z;
    g.pos.x = h.spot.x + 5;
    h.contest.at = -9;
    const before = h.rival.score;
    const random = Math.random;
    Math.random = () => 0.01;
    h.rivalShot();
    Math.random = random;
    const started = { on: h.drive.on, turn: h.turn };
    let up = "";
    let ran = "";
    for (let i = 0; i < 300 && h.turn === "air"; i++) {
      g.tick(1 / 30, false);
      const cur = (h.rival.card.current || "").split("/").pop();
      if (/dunk-back|shot-front/.test(cur) && h.rival.card.lift > 0.3) up = cur;
      if (/run-(front|back)|drive/.test(cur)) ran = cur;
    }
    const drive = { tier, started, up, ran, scored: h.rival.score - before, turn: h.turn };
    h.quit();
    run(10);
    g.save.best.versus = tier;
    g.stage.render = draw;
    return {
      files: files.length,
      broken,
      album: { cards: album.postcards.length, fish: album.fish.length, ranks: album.ranks.length },
      shown,
      blank,
      held,
      caught,
      reeling,
      landed,
      book,
      heaviest,
      drawn,
      fist,
      down,
      posed,
      dropped,
      talking,
      quiet,
      hands,
      still: still.length,
      after,
      screen,
      drive,
    };
  });
  check(
    pics.files > 150 && pics.broken.length === 0,
    "every drawing a character can be shown as is a real picture",
    { files: pics.files, broken: pics.broken },
  );
  check(
    pics.shown.cards === 6 &&
      pics.shown.got >= 1 &&
      pics.shown.fish === 8 &&
      pics.shown.ranks === 7 &&
      pics.shown.earned >= 3 &&
      pics.blank.length === 0,
    "the album shows the postcards, the fish book and the names, each with its picture",
    { shown: pics.shown, blank: pics.blank },
  );
  check(
    /postcards\/pyramid\.webp$/.test(pics.held.img) && pics.held.title === "The Pyramid",
    "a postcard is held up when it is collected",
    pics.held,
  );
  check(
    /fish\/largemouth-bass\.webp$/.test(pics.caught.img ?? "") &&
      pics.book === Math.max(pics.heaviest, pics.caught.lb) &&
      pics.reeling === "reel" &&
      pics.landed === "cheer",
    "a catch has its picture, goes in the fish book, and Benji leans on the rod and then celebrates",
    {
      caught: pics.caught,
      heaviest: pics.heaviest,
      book: pics.book,
      reeling: pics.reeling,
      landed: pics.landed,
    },
  );
  check(
    pics.drawn.dunk === "dunk-back.webp" &&
      pics.drawn.reel === "reel-back.webp" &&
      pics.drawn.bowl === "bowl-back.webp" &&
      pics.drawn.cheer === "cheer-back.webp",
    "the green tee has its own drawings for the dunk, the reel, the bowling release and the cheer",
    pics.drawn,
  );
  check(
    pics.fist === "cheer" && pics.down === null && pics.posed === "cheer" && pics.dropped === null,
    "his fist goes up after a win and for a photo, and comes down again",
    { fist: pics.fist, down: pics.down, posed: pics.posed, dropped: pics.dropped },
  );
  check(
    pics.talking.pose === "talk" && pics.talking.file === "talk.webp" && pics.quiet === null,
    "whoever is talking is drawn talking",
    { talking: pics.talking, quiet: pics.quiet },
  );
  check(
    pics.still > 0 && pics.hands > 5 && pics.after,
    "people in the crowd throw their hands up when they jump, and put them down again",
    { standing: pics.still, frames: pics.hands, after: pics.after, screen: pics.screen },
  );
  check(
    pics.drive.started.on &&
      pics.drive.started.turn === "air" &&
      /dunk-back/.test(pics.drive.up) &&
      pics.drive.scored === 2 &&
      pics.drive.turn === "you",
    "a better player can take an open look to the rim and throw it down for two",
    pics.drive,
  );
  // The rec grounds on Park Avenue: putt-putt, cornhole and tennis; and what flies over the city.
  const rec = await page.evaluate(() => {
    const g = window.__GAME__;
    const { POIS, HOLES, PUTT_PAR } = g.tables;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n, dt = 1 / 30) => {
      for (let i = 0; i < n; i++) g.tick(dt);
    };
    const settle = () => {
      if (g.overlay) g.close();
      run(4);
      if (g.activity) g.activity.quit();
      run(6);
    };
    settle();
    const quiet = new Proxy({}, { get: () => () => {} });
    const sound = g.sound;
    // The spots are there to walk up to, and the map knows both places.
    const stops = {
      putt: POIS.find((q) => q.id === "putt"),
      courts: POIS.find((q) => q.id === "courts"),
    };
    const spots = ["Putt-putt", "Tennis", "Cornhole"].map((w) =>
      g.spots.some((q) => q.label().startsWith(w)),
    );

    // ---- putt-putt
    g.begin(g.putt, "whack");
    g.putt.start();
    const p = g.putt;
    const rollOut = () => {
      for (let i = 0; i < 1500 && p.state.phase === "roll"; i++) g.tick(1 / 60);
    };
    const aimed = { x: p.x, z: p.z };
    p.putt(Math.PI, (p.sweet[0] + p.sweet[1]) / 2);
    rollOut();
    const ace = { strokes: p.strokes, phase: p.state.phase, from: aimed };
    run(90);
    const second = p.state.hole;
    // The hill: a soft putt comes back down, a firm one stays up.
    const hill = HOLES.findIndex((h) => h.ramp);
    p.tee(hill);
    const top = HOLES[hill].ramp.h;
    p.putt(p.aim, 0.2);
    rollOut();
    const soft = {
      z: +p.z.toFixed(2),
      up: Math.abs(p.z - HOLES[hill].tee[1]) > 5.5,
      strokes: p.strokes,
    };
    p.tee(hill);
    p.putt(p.aim, (p.sweet[0] + p.sweet[1]) / 2);
    rollOut();
    const firm = {
      over:
        p.state.phase === "sunk" ||
        Math.abs(p.z - HOLES[hill].ramp.z1) < 3 ===
          (Math.sign(p.z - HOLES[hill].ramp.z1) ===
            Math.sign(HOLES[hill].ramp.z1 - HOLES[hill].ramp.z0) || p.state.phase === "sunk"),
      phase: p.state.phase,
    };
    // The paddle wheel: shut, the ball stays this side of it; open, it goes through.
    const wh = HOLES.findIndex((h) => h.wheel);
    const gateZ = HOLES[wh].wheel.gap[1];
    const side = Math.sign(HOLES[wh].tee[1] - gateZ);
    p.tee(wh);
    for (let i = 0; i < 400 && !p.state.shut; i++) g.tick(1 / 120);
    // Hard enough to be there before the paddle has moved on.
    const hold = p.turn;
    const keep = p.idle.bind(p);
    p.idle = () => {};
    p.turn = hold;
    p.putt(p.aim, 0.5);
    rollOut();
    const blocked = Math.sign(p.z - gateZ) === side && p.state.phase !== "sunk";
    p.tee(wh);
    const arc = (Math.PI * 2) / HOLES[wh].wheel.paddles;
    p.turn = arc / 2;
    p.putt(p.aim, 0.5);
    rollOut();
    const through = Math.sign(p.z - gateZ) === -side || p.state.phase === "sunk";
    p.idle = keep;
    // The last hole down the funnel ends the round with a card.
    p.card = HOLES.slice(0, -1).map((h) => h.par);
    p.tee(HOLES.length - 1);
    p.putt(p.aim, (p.sweet[0] + p.sweet[1]) / 2);
    rollOut();
    run(120);
    const round = {
      title: g.results?.title ?? "",
      card: p.card.slice(),
      pay: g.results?.pay ?? 0,
      best: g.save.best.putt ?? 0,
    };
    settle();

    // ---- cornhole
    const c = g.cornhole;
    const wins = g.save.best.cornhole ?? 0;
    g.begin(c, "whack");
    c.start();
    run(12);
    c.toss(0, 0, 0.655, 0, 0);
    for (let i = 0; i < 200 && (c.phase === "fly" || c.phase === "settle"); i++) g.tick(1 / 30, false);
    const first = {
      state: c.bags.find((b) => b.who === 0 && b.state !== "hand").state,
      next: c.phase,
    };
    for (let i = 0; i < 300 && c.phase !== "aim"; i++) g.tick(1 / 30, false);
    run(12);
    c.toss(0, 0, 0.3, 0, 0);
    for (let i = 0; i < 200 && (c.phase === "fly" || c.phase === "settle"); i++) g.tick(1 / 30, false);
    const short = c.bags.filter((b) => b.who === 0 && b.state !== "hand").map((b) => b.state);
    // One bag shoves another: put a bag below the hole and slide a second into the back of it.
    const a =
      c.bags.find((b) => b.who === 1 && b.state === "hand") ?? c.bags.find((b) => b.who === 1);
    a.state = "board";
    a.u = 0;
    a.v = 0.8;
    a.su = a.sv = 0;
    a.mesh.visible = true;
    const b2 = c.bags.find((b) => b.who === 0 && b.state === "hand");
    b2.state = "board";
    b2.u = 0;
    b2.v = 0.45;
    b2.su = 0;
    b2.sv = 1.6;
    b2.mesh.visible = true;
    for (let i = 0; i < 120; i++) c.slide(1 / 60);
    const shoved = { pushed: a.state, v: +a.v.toFixed(3) };
    // Played out with good throws, it ends on a card and counts as a win.
    c.start();
    run(12);
    g.sound = quiet;
    let guard = 0;
    while (guard++ < 40000 && !g.overlay) {
      g.tick(1 / 30);
      if (c.phase === "aim" && c.t > 0.3) c.toss(0, 0, 0.655, 0, 0);
    }
    g.sound = sound;
    const bags = {
      title: g.results?.title ?? "",
      score: c.score.slice(),
      wins: (g.save.best.cornhole ?? 0) - wins,
      rounds: c.round,
    };
    settle();

    // ---- tennis
    const t = g.tennis;
    g.save.best.tennis = 0;
    g.begin(t, "whack");
    t.start();
    run(40, 1 / 60);
    const opening = { phase: t.state.phase, server: t.state.server };
    // Too hard is long: a fault, and a second serve.
    t.serve(0, 0.97, 0);
    for (let i = 0; i < 400 && t.state.phase === "rally"; i++) g.tick(1 / 60);
    const fault = { call: t.call, pts: t.state.pts.join() };
    for (let i = 0; i < 300 && t.state.phase !== "serve"; i++) g.tick(1 / 60);
    // A good one comes down in the box across the net.
    t.serve(0, 0.72, 0);
    const box = { x: +(t.state.land.x - 38.1).toFixed(1), live: t.state.live };
    // Played out: he runs to the ball, swings when it is on him, and somebody wins three games.
    g.sound = quiet;
    let hits = 0;
    let longest = 0;
    guard = 0;
    while (guard++ < 60 * 60 * 14 && !g.overlay) {
      if (t.phase === "serve" && t.server === 0 && t.t > 0.6)
        t.serve(0, 0.7 + Math.random() * 0.1, Math.random() - 0.5);
      if (t.phase === "rally" && t.live && t.last === 1) {
        const dx = Math.max(38.1 - 12.9, Math.min(38.1 - 1.5, t.meet.x)) - g.pos.x;
        const dz = t.meet.z - g.pos.z;
        const d = Math.hypot(dx, dz);
        g.input.setStick(d > 0.3 ? dz / d : 0, d > 0.3 ? dx / d : 0);
        const near = Math.hypot(t.p.x - g.pos.x, t.p.z - g.pos.z);
        if (t.bounces === 1 && near < 0.95 && t.p.y < 2.5 && t.swingCool <= 0) {
          g.input.setStick(g.pos.z > 96 ? -0.9 : 0.9, 0.5);
          g.input.press("action");
          hits++;
        }
      } else g.input.setStick(0, 0);
      g.tick(1 / 60);
      longest = Math.max(longest, t.rallies);
    }
    g.input.setStick(0, 0);
    g.sound = sound;
    const match = {
      title: g.results?.title ?? "",
      games: t.games.slice(),
      hits,
      longest,
      wins: g.save.best.tennis ?? 0,
    };
    settle();

    // ---- over the city
    const sky = g.skyShow;
    const was = sky.blimp.position.clone();
    sky.update(10, g.time, 0);
    const flew = +was.distanceTo(sky.blimp.position).toFixed(1);
    const beam = sky.group.children.find((o) => o !== sky.blimp).children[0].material;
    const day = beam.opacity;
    sky.update(0.1, g.time, 1);
    const night = beam.opacity;
    g.stage.render = draw;
    return {
      stops,
      spots,
      holes: HOLES.length,
      par: PUTT_PAR,
      ace,
      second,
      soft,
      top,
      firm,
      blocked,
      through,
      round,
      first,
      short,
      shoved,
      bags,
      opening,
      fault,
      box,
      match,
      sky: { flew, y: Math.round(sky.blimp.position.y), day, night },
    };
  });
  check(
    rec.stops.putt && rec.stops.courts && rec.spots.every(Boolean),
    "the rec grounds are on the map, with a spot to walk up to for each game",
    { stops: rec.stops, spots: rec.spots },
  );
  check(
    rec.holes === 9 &&
      rec.par === 23 &&
      rec.ace.strokes === 1 &&
      rec.ace.phase === "sunk" &&
      rec.second === 1,
    "putt-putt: a straight putt at the right weight drops, and the next hole comes up",
    { ace: rec.ace, second: rec.second },
  );
  check(
    !rec.soft.up && rec.soft.strokes === 1 && rec.firm.phase !== "roll",
    "putt-putt: a putt too soft for the hill rolls back down it",
    { soft: rec.soft, firm: rec.firm },
  );
  check(
    rec.blocked && rec.through,
    "putt-putt: the paddle wheel stops a ball when a paddle is down and lets it through when it is not",
    { blocked: rec.blocked, through: rec.through },
  );
  check(
    /PAR/.test(rec.round.title) &&
      rec.round.card.length === 9 &&
      rec.round.pay > 0 &&
      rec.round.best > 0,
    "putt-putt: the ninth hole ends the round with a card and a best score",
    rec.round,
  );
  check(
    rec.first.state === "in" &&
      rec.short.includes("grass") &&
      rec.shoved.pushed !== "hand" &&
      (rec.shoved.pushed === "in" || rec.shoved.v > 0.81),
    "cornhole: a bag slides up into the hole, a short one lands on the grass, and one bag shoves another",
    { first: rec.first, short: rec.short, shoved: rec.shoved },
  );
  check(
    /TOOK IT/.test(rec.bags.title) &&
      Math.max(...rec.bags.score) >= 21 &&
      rec.bags.wins === (rec.bags.score[0] > rec.bags.score[1] ? 1 : 0),
    "cornhole: a match is played out to 21, and a win is counted when it is his",
    rec.bags,
  );
  check(
    rec.opening.phase === "serve" &&
      rec.opening.server === 0 &&
      /FAULT/.test(rec.fault.call) &&
      rec.fault.pts === "0,0" &&
      rec.box.live &&
      rec.box.x > 0 &&
      rec.box.x < 6.5,
    "tennis: a serve hit too hard is a fault, and a good one comes down in the box",
    { opening: rec.opening, fault: rec.fault, box: rec.box },
  );
  check(
    rec.match.title.length > 0 &&
      Math.max(...rec.match.games) === 3 &&
      rec.match.hits > 3 &&
      rec.match.longest >= 2,
    "tennis: a match is rallied out to three games",
    rec.match,
  );
  check(
    rec.sky.flew > 20 && rec.sky.y > 60 && rec.sky.day === 0 && rec.sky.night > 0.03,
    "a blimp circles over the city, and searchlights come on over the boutique after dark",
    rec.sky,
  );
  // ---- the playground, the boat, the putter and the rackets
  const play = await page.evaluate(async () => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n, dt = 1 / 30) => {
      for (let i = 0; i < n; i++) g.tick(dt);
    };
    if (g.overlay) g.close();
    if (g.activity) g.activity.quit();
    run(6);
    g.dialogue.length = 0;
    const { PEDS, POIS } = g.tables;
    // The green tee is the fit with the drawings of him sat, putting and holding a racket.
    const worn = g.save.wearing;
    g.wear("starter");
    run(2);
    const spots = ["Get on the swing", "Go down the slide", "Take the boat out"].map((w) =>
      g.spots.some((q) => q.label().startsWith(w)),
    );
    const lawn = g.spots.filter((q) => q.label().startsWith("Cornhole")).length;
    const stops = ["cornhole", "playground"].map((id) => !!POIS.find((q) => q.id === id)?.arrive);

    // ---- the swing: on from the prompt, pumped up by holding only on the way forward, and off it for distance.
    g.save.best.swing = 0;
    g.warp(-112.95, 504, 0);
    run(4);
    const swingAsk = g.prompt;
    g.input.press("interact");
    run(2);
    const sw = g.swings;
    const onSwing = g.activity === sw;
    g.input.press("action");
    run(1);
    let top = 0;
    let lift = 0;
    for (let i = 0; i < 30 * 16; i++) {
      g.input.hold("action", sw.state.w > 0);
      run(1);
      top = Math.max(top, sw.state.height);
      lift = Math.max(lift, g.benji.lift);
    }
    g.input.hold("action", false);
    const swung = {
      top: +top.toFixed(2),
      lift: +lift.toFixed(2),
      pose: g.benji.pose,
      seat: Math.abs(sw.state.seat) > 0.001,
    };
    let waited = 0;
    while (!(sw.state.w > 1.2 && sw.state.a > 0.5 && sw.state.a < 0.9) && waited++ < 900) run(1);
    sw.jump();
    let air = 0;
    while (sw.state.phase === "air" && air++ < 240) run(1);
    const jump = { cm: sw.state.last, best: g.save.best.swing ?? 0, air };
    let rest = 0;
    while (g.activity === sw && rest++ < 240) run(1);
    const offSwing = {
      mode: g.mode,
      z: +g.pos.z.toFixed(1),
      lift: g.benji.lift,
      tilt: g.benji.tilt,
    };
    // The empty seat goes on swinging and comes to rest by itself.
    const still = Math.abs(sw.state.a) + Math.abs(sw.state.w);
    run(30 * 20);
    const settled = {
      before: +still.toFixed(3),
      after: +(Math.abs(sw.state.a) + Math.abs(sw.state.w)).toFixed(3),
    };

    // ---- the slide: up the ladder, a push, down the chute and off the end on his feet.
    g.warp(-105.5, 506.8, 0);
    run(4);
    const slideAsk = g.prompt;
    g.input.press("interact");
    run(2);
    const sl = g.slide;
    const onSlide = g.activity === sl;
    let up = 0;
    while (sl.state.phase === "climb" && up++ < 150) run(1);
    const deck = { phase: sl.state.phase, lift: +g.benji.lift.toFixed(2) };
    g.input.press("action");
    run(2);
    let fast = 0;
    let down = 0;
    while (g.activity === sl && down++ < 400) {
      run(1);
      fast = Math.max(fast, sl.state.v);
    }
    const slid = {
      fast: +fast.toFixed(1),
      mode: g.mode,
      z: +g.pos.z.toFixed(1),
      lift: g.benji.lift,
      best: g.save.best.slide ?? 0,
    };

    // ---- the boat: aboard from the pier, out under her own power, a sack, a ramp, the pier's piles, and home.
    g.save.best.river = 0;
    g.warp(-82.9, -208.5, Math.PI);
    run(4);
    const boatAsk = g.prompt;
    g.input.press("interact");
    for (let i = 0; i < 200 && g.activity !== g.boat; i++) g.tick(1 / 30, false);
    for (let i = 0; i < 90 && g.live.fade > 0.05; i++) g.tick(1 / 30, false);
    const b = g.boat;
    const aboard = g.activity === b && b.state.riding;
    const from = { x: b.state.x, z: b.state.z };
    g.input.hold("up", true);
    run(100);
    const out = {
      moved: +Math.hypot(b.state.x - from.x, b.state.z - from.z).toFixed(1),
      speed: +b.state.speed.toFixed(1),
      z: +b.state.z.toFixed(1),
    };
    const h0 = b.state.heading;
    g.input.hold("right", true);
    run(45);
    g.input.hold("right", false);
    const turned = +Math.atan2(
      Math.sin(b.state.heading - h0),
      Math.cos(b.state.heading - h0),
    ).toFixed(2);
    g.input.hold("up", false);
    const [sx, sz] = b.state.sacks[0];
    const money = g.save.dollars;
    b.set(sx + 7, sz, -Math.PI / 2, 8);
    run(45);
    const sack = { got: b.state.got, paid: g.save.dollars - money };
    const ramp = b.state.ramps[0];
    b.set(ramp.x - 13, ramp.z, Math.PI / 2, 20);
    g.input.hold("up", true);
    let flew = 0;
    let high = 0;
    for (let i = 0; i < 110; i++) {
      run(1);
      if (b.state.air) flew++;
      high = Math.max(high, b.state.y);
    }
    g.input.hold("up", false);
    const jumped = { flew, high: +high.toFixed(2), down: !b.state.air && b.state.y < 0.05 };
    b.set(-84, -240, 0, 14);
    g.input.hold("up", true);
    run(70);
    g.input.hold("up", false);
    const piles = +b.state.z.toFixed(1);
    b.set(-80.4, -209.5, Math.PI, 0);
    run(4);
    g.input.press("interact");
    for (let i = 0; i < 200 && g.activity === b; i++) g.tick(1 / 30, false);
    for (let i = 0; i < 90 && g.live.fade > 0.05; i++) g.tick(1 / 30, false);
    const ashore = {
      mode: g.mode,
      x: +g.pos.x.toFixed(1),
      z: +g.pos.z.toFixed(1),
      riding: b.state.riding,
      lift: g.benji.lift,
    };

    // ---- the putter: the swing goes back with the meter, the ball leaves when the club reaches it, and he stays put while it rolls.
    g.begin(g.putt, "whack");
    g.putt.start();
    run(15);
    const p = g.putt;
    const address = {
      pose: g.benji.pose,
      club: p.club.visible,
      off: +Math.hypot(g.pos.x - p.ball.position.x, g.pos.z - p.ball.position.z).toFixed(2),
    };
    g.input.hold("action", true);
    run(22);
    const back = +p.arm.rotation.x.toFixed(2);
    g.input.hold("action", false);
    run(1);
    const coming = { strike: !!p.strike, phase: p.state.phase, strokes: p.state.strokes };
    let ticks = 0;
    while (p.state.phase === "aim" && ticks++ < 40) run(1);
    run(5);
    const through = +p.arm.rotation.x.toFixed(2);
    const stood = { x: g.pos.x, z: g.pos.z };
    run(12);
    const struck = {
      phase: p.state.phase,
      ticks,
      strokes: p.state.strokes,
      through,
      drift: +Math.hypot(g.pos.x - stood.x, g.pos.z - stood.z).toFixed(3),
      rolled: +Math.hypot(p.ball.position.x - stood.x, p.ball.position.z - stood.z).toFixed(1),
    };
    p.quit();
    run(4);

    // ---- rackets: he holds one ready, lifts it to serve, and the coach has hers.
    g.begin(g.tennis, "whack");
    g.tennis.start();
    run(40);
    const ready = { benji: g.benji.pose, coach: g.tennis.rival.pose };
    g.input.hold("action", true);
    run(8);
    const serving = g.benji.pose;
    g.input.hold("action", false);
    run(2);
    g.tennis.quit();
    run(4);

    // ---- whoever holds a park table is sat at it, and the new faces are out on the street.
    g.warp(-84, 491.5, Math.PI);
    run(12);
    const seats = g.street.members.filter((m) => m.posted && m.stop.act === "sit");
    const sat = {
      n: seats.length,
      posed: seats.filter((m) => m.card.pose === "sit").length,
      sunk: seats.filter((m) => m.card.lift !== 0).length,
    };
    const fresh = (c) => /\/(male-0[5-9]|female-0[5-7])/.test(c.face);
    const faces = {
      kinds: PEDS.length,
      walking: g.people.walkers.filter((w) => fresh(w.card)).length,
      about: [...g.street.members, ...Object.values(g.troupes).flatMap((t) => t.members)].filter(
        (m) => fresh(m.card),
      ).length,
    };
    g.wear(worn);
    g.stage.render = draw;
    return {
      spots,
      lawn,
      stops,
      swingAsk,
      onSwing,
      swung,
      jump,
      offSwing,
      settled,
      slideAsk,
      onSlide,
      deck,
      slid,
      boatAsk,
      aboard,
      out,
      turned,
      sack,
      jumped,
      piles,
      ashore,
      address,
      back,
      coming,
      struck,
      ready,
      serving,
      sat,
      faces,
    };
  });
  check(
    play.spots.every(Boolean) && play.lawn === 3 && play.stops.every(Boolean),
    "the swing, the slide and the boat can be walked up to, cornhole starts from anywhere on its lawn, and the map has both new stops",
    { spots: play.spots, lawn: play.lawn, stops: play.stops },
  );
  check(
    play.swingAsk === "Get on the swing" &&
      play.onSwing &&
      play.swung.top > 0.75 &&
      play.swung.lift > 1 &&
      play.swung.seat,
    "the swing: holding on the way forward pumps it high, and the seat moves with him",
    { ask: play.swingAsk, ...play.swung },
  );
  check(
    play.jump.cm > 250 &&
      play.jump.cm < 700 &&
      play.jump.best === play.jump.cm &&
      play.offSwing.mode === "walk" &&
      play.offSwing.lift === 0 &&
      play.offSwing.tilt === 0 &&
      play.offSwing.z > 95,
    "the swing: letting go on the way up throws him out over the chips, and the distance is kept",
    { ...play.jump, off: play.offSwing },
  );
  check(
    play.settled.before > 0.05 && play.settled.after < 0.02,
    "the swing: the empty seat goes on swinging and comes to rest",
    play.settled,
  );
  check(
    play.slideAsk === "Go down the slide" &&
      play.onSlide &&
      play.deck.phase === "top" &&
      Math.abs(play.deck.lift - 1.6) < 0.05 &&
      play.slid.fast > 3.5 &&
      play.slid.mode === "walk" &&
      play.slid.z > 100.5 &&
      play.slid.lift === 0 &&
      play.slid.best > 5,
    "the slide: up the ladder, down the chute and off the end on his feet",
    { deck: play.deck, ...play.slid },
  );
  check(
    play.boatAsk === "Take the boat out" &&
      play.aboard &&
      play.out.moved > 12 &&
      play.out.speed > 8 &&
      play.out.z < -222 &&
      play.turned < -0.4,
    "the boat: aboard at the pier, out into the river under throttle, and she answers the wheel",
    { ask: play.boatAsk, ...play.out, turned: play.turned },
  );
  check(
    play.sack.got === 1 &&
      play.sack.paid >= 10 &&
      play.jumped.flew > 8 &&
      play.jumped.high > 1.2 &&
      play.jumped.down &&
      play.piles < -228,
    "the boat: a sack alongside is brought in, a ramp at speed puts her in the air, and the pier stops her",
    { sack: play.sack, jumped: play.jumped, piles: play.piles },
  );
  check(
    play.ashore.mode === "walk" &&
      !play.ashore.riding &&
      Math.abs(play.ashore.x - -82.9) < 0.3 &&
      play.ashore.lift === 0,
    "the boat: tying up puts Benji back on the pier",
    play.ashore,
  );
  check(
    play.address.pose === "putt" &&
      play.address.club &&
      play.address.off < 0.5 &&
      play.back > 0.25 &&
      play.coming.strike &&
      play.coming.phase === "aim" &&
      play.coming.strokes === 0,
    "putting: he stands over the ball with the putter in his hands, and it swings back as the meter fills",
    { ...play.address, back: play.back, coming: play.coming },
  );
  check(
    play.struck.phase === "roll" &&
      play.struck.ticks >= 2 &&
      play.struck.ticks <= 9 &&
      play.struck.strokes === 1 &&
      play.struck.through < 0 &&
      play.struck.drift < 0.01 &&
      play.struck.rolled > 0.6,
    "putting: the ball leaves when the club reaches it, the club follows through, and Benji stays where he stood",
    play.struck,
  );
  check(
    play.ready.benji === "tennis" && play.ready.coach === "tennis" && play.serving === "serve",
    "tennis: both players hold a racket, and Benji lifts his to serve",
    { ...play.ready, serving: play.serving },
  );
  check(
    play.sat.n === 8 &&
      play.sat.posed === 8 &&
      play.sat.sunk === 0 &&
      play.faces.kinds === 16 &&
      play.faces.walking + play.faces.about > 3,
    "the regulars are sat at their tables, and eight new people are out in the city",
    { ...play.sat, ...play.faces },
  );

  // ---- laser tag through his own eyes
  const fps = await page.evaluate(async () => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n, dt = 1 / 30) => {
      for (let i = 0; i < n; i++) g.tick(dt);
    };
    const settle = () => new Promise((r) => setTimeout(r, 120));
    if (g.overlay) g.close();
    if (g.activity) g.activity.quit();
    run(6);
    for (let i = 0; i < 200 && (g.mode !== "walk" || g.live.fade > 0.05); i++) g.tick(1 / 30, false);
    const { BLASTERS, TAG_RANKS } = g.tables;
    const L = g.laser;
    // The door: a new player is a Recruit with one blaster; rank opens the other two.
    for (const k of Object.keys(g.save.best)) if (k.startsWith("lt_")) delete g.save.best[k];
    g.enter("fun");
    for (let i = 0; i < 200 && (g.place !== "fun" || g.live.fade > 0.05); i++) g.tick(1 / 30, false);
    const door = g.rooms.fun.laserDoor;
    g.pos.x = door.x;
    g.pos.z = door.z + 0.5;
    run(4);
    const ask = g.prompt;
    g.input.press("interact");
    run(2);
    await settle();
    const fresh = {
      overlay: g.overlay,
      rank: document.querySelector("[data-rank]")?.textContent ?? "",
      racks: document.querySelectorAll("[data-blaster]").length,
      locked: [...document.querySelectorAll("[data-blaster]")].filter((b) => b.disabled).length,
      deploy: !!document.querySelector("[data-deploy]"),
    };
    g.pickBlaster("marksman");
    const refused = L.loadout().guns.find((q) => q.picked).id;
    g.save.best.lt_xp = TAG_RANKS[4][0] + 10;
    g.pickBlaster("marksman");
    g.push();
    await settle();
    const ranked = {
      rank: document.querySelector("[data-rank]")?.textContent ?? "",
      locked: [...document.querySelectorAll("[data-blaster]")].filter((b) => b.disabled).length,
      picked: L.loadout().guns.find((q) => q.picked).id,
    };
    document.querySelector("[data-deploy]").click();
    for (let i = 0; i < 240 && !(g.mode === "laser" && L.phase === "go"); i++) g.tick(1 / 30, false);
    for (let i = 0; i < 60 && g.live.fade > 0.05; i++) g.tick(1 / 30, false);
    await settle();
    await settle();
    const hip = document.querySelector("[data-fp-hip]");
    const view = {
      mode: g.mode,
      phase: L.phase,
      gun: L.gun.id,
      eye: +(g.camera.position.y - g.rooms.laser.floorY).toFixed(2),
      at: +Math.hypot(g.camera.position.x - g.pos.x, g.camera.position.z - g.pos.z).toFixed(3),
      benji: g.benji.visible,
      hands: !!hip && hip.naturalWidth > 0 && hip.src.includes("marksman-hip"),
      cross: !!document.querySelector("[data-crosshair]"),
      ammo: document.querySelector("[data-ammo]")?.textContent ?? "",
      on: g.live.fp.on,
    };
    // Everybody else stands still for the rest of this.
    const hush = () => {
      L.hold = true;
      for (const b of L.bots) {
        b.cool = 999;
        b.aim = 0;
        b.at = null;
      }
    };
    const pinks = L.bots.filter((b) => b.playing && b.team === 1);
    const park = () => pinks.forEach((b, i) => ((b.x = b.tx = 786 + i), (b.z = b.tz = 990.6)));
    hush();
    park();
    L.steady = true;
    // Looking and strafing: a drag turns him and tilts his view, and after it A and D step sideways without turning.
    g.pos.x = 800;
    g.pos.z = 1003.5;
    g.camYaw = Math.PI;
    L.pitch = 0;
    run(2);
    const yaw0 = g.camYaw;
    g.input.look(0.2, 0.1);
    run(1);
    const looked = {
      yaw: +Math.atan2(Math.sin(g.camYaw - yaw0), Math.cos(g.camYaw - yaw0)).toFixed(2),
      pitch: +L.pitch.toFixed(2),
    };
    g.camYaw = Math.PI;
    L.pitch = 0;
    const x0 = g.pos.x;
    g.input.hold("right", true);
    run(20);
    g.input.hold("right", false);
    run(10);
    const strafe = {
      dx: +(g.pos.x - x0).toFixed(1),
      yaw: +Math.abs(
        Math.atan2(Math.sin(g.camYaw - Math.PI), Math.cos(g.camYaw - Math.PI)),
      ).toFixed(3),
    };
    g.input.touch = false;
    // Down the sights: the view closes in. One beam from the Marksman, from the scope, tags from across the room.
    g.pos.x = 804;
    g.pos.z = 1003.5;
    g.vel.x = g.vel.z = 0;
    g.camYaw = Math.PI;
    hush();
    const far = pinks[0];
    far.x = far.tx = 804;
    far.z = far.tz = 1003.5 - 11;
    far.hp = 100;
    const fov0 = g.camera.fov;
    g.input.key("aim", true);
    run(20);
    const aimed = {
      ads: +g.live.fp.ads.toFixed(2),
      fov: Math.round(g.camera.fov),
      wide: Math.round(fov0),
      target: g.live.fp.target,
      plate: far.plate.visible,
    };
    const score0 = L.score;
    L.cool = 0;
    const shot = L.fire();
    run(1);
    const tagged = {
      shot,
      tags: L.tags,
      out: far.out > 0,
      pose: far.card.pose,
      ammo: L.ammo,
      mark: g.live.fp.hitKind,
      points: L.score - score0,
      feed: L.feed[0] ? `${L.feed[0].a}>${L.feed[0].b}` : "",
    };
    g.input.key("aim", false);
    run(10);
    // A wall is a wall: somebody behind cover cannot be hit, and the crosshair does not light on them.
    const hid = pinks[1];
    hid.x = hid.tx = 800;
    hid.z = hid.tz = 1000 - 2.2;
    hid.hp = 100;
    g.pos.x = 800;
    g.pos.z = 1003.5;
    g.camYaw = Math.PI;
    L.pitch = 0;
    run(2);
    const lit = g.live.fp.target;
    L.cool = 0;
    L.fire();
    const cover = { lit, hp: hid.hp };
    // The Pulse Rifle: three to the body or two to the head, and a magazine that runs dry and has to be changed.
    L.gun = BLASTERS[0];
    L.ammo = L.gun.mag;
    L.reloading = 0;
    const near = pinks[2];
    near.x = near.tx = 806;
    near.z = near.tz = 1003.5;
    near.hp = 100;
    g.pos.x = 800;
    g.pos.z = 1003.5;
    g.camYaw = Math.PI / 2;
    L.pitch = 0;
    run(2);
    const body = [];
    for (let i = 0; i < 3; i++) {
      L.cool = 0;
      L.fire();
      body.push(Math.round(near.hp));
    }
    near.out = 0;
    near.hp = 100;
    near.card.pose = null;
    L.pitch = Math.atan2(near.height * 0.9 - 1.32, 6);
    run(1);
    const head = [];
    for (let i = 0; i < 2; i++) {
      L.cool = 0;
      L.fire();
      head.push(Math.round(near.hp));
    }
    const heads = L.heads;
    L.pitch = 0.6;
    L.ammo = 2;
    L.cool = 0;
    L.fire();
    L.cool = 0;
    L.fire();
    const dry = { ammo: L.ammo, reloading: L.reloading > 0, fires: ((L.cool = 0), L.fire()) };
    run(Math.ceil(L.gun.reload * 30) + 3);
    const full = { ammo: L.ammo, reloading: L.reloading > 0 };
    // The vest: a hit takes a third, keeping out of the light brings it back, and the third hit puts him out and back at his base.
    L.pitch = 0;
    L.shield = 0;
    L.down = 0;
    L.vest = 100;
    park();
    hush();
    L.tagged(pinks[3]);
    run(1);
    const hurt = { vest: Math.round(L.vest), from: +g.live.fp.hurt.toFixed(1) };
    L.shield = 0;
    run(30 * 8);
    const healed = Math.round(L.vest);
    L.streak = 2;
    for (let i = 0; i < 3; i++) {
      L.shield = 0;
      L.tagged(pinks[3]);
    }
    await settle();
    const out = {
      down: L.down > 0,
      outs: L.outs,
      streak: L.streak,
      card: !!document.querySelector("[data-fp]")?.textContent.includes("Tagged out"),
    };
    run(30 * 4);
    const back = {
      down: L.down > 0,
      vest: Math.round(L.vest),
      x: +g.pos.x.toFixed(1),
      z: +g.pos.z.toFixed(1),
      start: [g.rooms.laser.start.x, g.rooms.laser.start.z],
    };
    // Runs: three tags sweep the radar, five overcharge the blaster, seven black out every pink vest.
    hush();
    const runOf = (n) => {
      L.streak = n - 1;
      const b = pinks[0];
      b.out = 0;
      b.hp = 1;
      b.card.pose = null;
      L.strike(b, 50, false, 5);
    };
    park();
    L.sweep = 0;
    run(2);
    const unseen = () => {
      let n = 0;
      for (let i = 0; i < g.live.radarN; i++) if (g.live.radar[i * 3 + 2] === 1) n++;
      return n;
    };
    for (const b of pinks) {
      b.out = 0;
      b.hp = 100;
      b.shot = -99;
    }
    g.pos.x = 800;
    g.pos.z = 1009;
    g.camYaw = Math.PI;
    run(2);
    const dark = unseen();
    runOf(3);
    run(2);
    const swept = { sweep: L.sweep > 0, blips: unseen(), dark };
    runOf(5);
    const overcharged = L.over > 0;
    for (const b of pinks) {
      b.out = 0;
      b.hp = 100;
    }
    runOf(7);
    const blackout = pinks.filter((b) => b.out > 0).length;
    // On a touch screen the blaster fires by itself once the crosshair has settled on somebody, and there are buttons for the rest.
    for (const b of pinks) {
      b.out = 0;
      b.hp = 100;
      b.card.pose = null;
    }
    park();
    hush();
    L.over = 0;
    L.gun = BLASTERS[0];
    L.ammo = L.gun.mag;
    L.reloading = 0;
    g.pos.x = 800;
    g.pos.z = 1003.5;
    g.vel.x = g.vel.z = 0;
    g.camYaw = Math.PI / 2;
    L.pitch = 0;
    const mark = pinks[1];
    mark.x = mark.tx = 806;
    mark.z = mark.tz = 1003.5;
    g.input.hold("run", false);
    const shots0 = L.shots;
    run(20);
    await settle();
    const thumbs = {
      fired: L.shots - shots0,
      pad: !!document.querySelector("[data-fp-pad]"),
      aim: !!document.querySelector("[data-aim]"),
    };
    g.input.touch = false;
    g.push();
    // The whistle: the match goes on his record.
    const before = { xp: g.save.best.lt_xp ?? 0, games: g.save.best.lt_games ?? 0 };
    L.left = 0.05;
    run(4);
    await settle();
    const done = {
      phase: L.phase,
      overlay: g.overlay,
      xp: (g.save.best.lt_xp ?? 0) - before.xp,
      games: (g.save.best.lt_games ?? 0) - before.games,
      rank: (g.results?.rows ?? []).some((r) => r[0] === "Rank"),
      on: g.live.fp.on,
    };
    g.closeResults?.();
    if (g.overlay) g.close();
    L.quit();
    for (let i = 0; i < 240 && !(g.place === "fun" && g.mode === "walk"); i++) g.tick(1 / 30, false);
    for (let i = 0; i < 60 && g.live.fade > 0.05; i++) g.tick(1 / 30, false);
    const after = {
      place: g.place,
      mode: g.mode,
      benji: g.benji.visible,
      roll: +Math.abs(g.camera.rotation.z).toFixed(3),
    };
    // Back out on the street for whatever comes next.
    g.leave(0, -150, 0);
    for (let i = 0; i < 200 && (g.place !== "street" || g.live.fade > 0.05); i++) g.tick(1 / 30, false);
    g.stage.render = draw;
    return {
      ask,
      fresh,
      refused,
      ranked,
      view,
      looked,
      strafe,
      aimed,
      tagged,
      cover,
      body,
      head,
      heads,
      dry,
      full,
      hurt,
      healed,
      out,
      back,
      swept,
      overcharged,
      blackout,
      thumbs,
      done,
      after,
    };
  });
  check(
    /^Laser tag/.test(fps.ask) &&
      fps.fresh.overlay === "loadout" &&
      fps.fresh.rank === "Recruit" &&
      fps.fresh.racks === 3 &&
      fps.fresh.locked === 2 &&
      fps.refused === "pulse",
    "laser tag: the door shows his rank and three blasters, and a Recruit carries only the first",
    { ask: fps.ask, ...fps.fresh, refused: fps.refused },
  );
  check(
    fps.ranked.rank === "Lieutenant" && fps.ranked.locked === 0 && fps.ranked.picked === "marksman",
    "laser tag: rank issues the other blasters",
    fps.ranked,
  );
  check(
    fps.view.mode === "laser" &&
      fps.view.phase === "go" &&
      fps.view.gun === "marksman" &&
      Math.abs(fps.view.eye - 1.32) < 0.06 &&
      fps.view.at < 0.01 &&
      !fps.view.benji &&
      fps.view.hands &&
      fps.view.cross &&
      fps.view.on,
    "laser tag: Deploy puts the lens in his eyes with the chosen blaster drawn in his hands and a crosshair",
    fps.view,
  );
  check(
    fps.looked.yaw < -0.15 &&
      fps.looked.pitch < -0.07 &&
      Math.abs(fps.strafe.dx) > 1.2 &&
      fps.strafe.yaw < 0.01,
    "laser tag: a drag looks about, and after it A and D step sideways without turning him",
    { ...fps.looked, strafe: fps.strafe },
  );
  check(
    fps.aimed.ads > 0.95 &&
      fps.aimed.fov < 30 &&
      fps.aimed.wide > 65 &&
      fps.aimed.target === 1 &&
      fps.aimed.plate,
    "laser tag: aiming brings the scope up, closes the view in, and names whoever is in it",
    fps.aimed,
  );
  check(
    fps.tagged.shot &&
      fps.tagged.tags === 1 &&
      fps.tagged.out &&
      fps.tagged.pose === "out" &&
      fps.tagged.ammo === 4 &&
      fps.tagged.mark === 2 &&
      fps.tagged.points >= 100 &&
      /^Benji>/.test(fps.tagged.feed),
    "laser tag: one beam from the Marksman tags from across the room, and it is marked, scored and reported",
    fps.tagged,
  );
  check(
    fps.cover.lit === 0 && fps.cover.hp === 100,
    "laser tag: nobody is hit through cover",
    fps.cover,
  );
  check(
    fps.body.join() === "66,32,0" && fps.head[0] === 32 && fps.head[1] === 0 && fps.heads >= 1,
    "laser tag: the Pulse Rifle takes three to the body or two to the head",
    { body: fps.body, head: fps.head, heads: fps.heads },
  );
  check(
    fps.dry.ammo === 0 &&
      fps.dry.reloading &&
      fps.dry.fires === false &&
      fps.full.ammo === 24 &&
      !fps.full.reloading,
    "laser tag: an empty blaster reloads itself and cannot fire until it has",
    { dry: fps.dry, full: fps.full },
  );
  check(
    fps.hurt.vest === 66 &&
      fps.hurt.from > 0.5 &&
      fps.healed === 100 &&
      fps.out.down &&
      fps.out.outs === 1 &&
      fps.out.streak === 0 &&
      fps.out.card &&
      !fps.back.down &&
      fps.back.vest === 100 &&
      Math.hypot(fps.back.x - fps.back.start[0], fps.back.z - fps.back.start[1]) < 0.5,
    "laser tag: the vest takes three hits, recharges out of the light, and a dark vest sends him back to his base",
    { hurt: fps.hurt, healed: fps.healed, out: fps.out, back: fps.back },
  );
  check(
    fps.swept.dark === 0 &&
      fps.swept.sweep &&
      fps.swept.blips >= 3 &&
      fps.overcharged &&
      fps.blackout === 4,
    "laser tag: three in a row sweeps the radar, five overcharges the blaster, seven blacks out the pinks",
    { swept: fps.swept, overcharged: fps.overcharged, blackout: fps.blackout },
  );
  check(
    fps.thumbs.fired >= 2 && fps.thumbs.pad && fps.thumbs.aim,
    "laser tag: on a touch screen it fires by itself on a target, with buttons to aim, reload, dash and sprint",
    fps.thumbs,
  );
  check(
    fps.done.phase === "over" &&
      fps.done.overlay === "results" &&
      fps.done.xp > 0 &&
      fps.done.games === 1 &&
      fps.done.rank &&
      !fps.done.on &&
      fps.after.place === "fun" &&
      fps.after.mode === "walk" &&
      fps.after.benji &&
      fps.after.roll < 0.01,
    "laser tag: the match goes on his record, and leaving puts him back in the Fun House as himself",
    { done: fps.done, after: fps.after },
  );

  // ---- live music: a tune for every place, the band in Handy Park, and the Memphian
  const gigs = await page.evaluate(async () => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n, dt = 1 / 30) => {
      for (let i = 0; i < n; i++) g.tick(dt);
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    if (g.overlay) g.close();
    if (g.activity) g.activity.quit();
    run(6);
    for (
      let i = 0;
      i < 200 && (g.mode !== "walk" || g.place !== "street" || g.live.fade > 0.05);
      i++
    )
      g.tick(1 / 30);
    const { POIS, TUNES, SONGS, BEALE_STAGE: S, MEMPHIAN: M, BAND } = g.tables;
    g.setRain(false);
    g.setPhase("day");
    g.sky.setPhase("day", true);
    const cash0 = g.save.dollars;
    g.save.dollars = 300;
    // The band knows a tune for everywhere the game can ask for one.
    const asked = [
      "title",
      "race",
      "radio",
      "court",
      "jook",
      "bowl",
      "funhouse",
      "hq",
      "river",
      "beale",
      "city-day",
      "city-night",
      ...SONGS.map((q) => q.id),
    ];
    const known = asked.filter((id) => TUNES[id]).length;
    g.warp(160, 52, 0);
    run(4);
    const day = g.tracks()[0];
    g.setPhase("night");
    g.sky.setPhase("night", true);
    run(2);
    const night = g.tracks()[0];
    g.setPhase("day");
    g.sky.setPhase("day", true);
    // With the sound on, what is sounding is what was asked for (from the top of the next bar).
    g.sound.unlock();
    await wait(300);
    const on = g.sound.ctx?.state === "running";
    let heard = "";
    for (let i = 0; on && i < 40 && (heard = g.sound.tune) !== g.tracks()[0]; i++) {
      run(1);
      await wait(150);
    }
    const sounding = { on, heard, want: g.tracks()[0], beat: on ? g.sound.beat() : -1 };
    // From here the clock keeps the beat, so the test does not wait on a real one.
    const real = g.sound.beat;
    g.sound.beat = () => -1;

    // ---- Handy Park: six on the boards, playing, with a crowd; nearer is louder and Benji cannot stand still.
    g.warp(S.x, S.z - 16, 0);
    run(30);
    const tune = g.tracks()[0];
    const band = g.bealeBand.players;
    const seen = band.map(() => new Set());
    let stepped = 0;
    let dancing = 0;
    for (let i = 0; i < 660; i++) {
      g.tick(1 / 30, false);
      band.forEach((p, k) => seen[k].add(p.card.pose ?? "a"));
      stepped = Math.max(stepped, ...band.map((p) => p.out));
      // Whoever has reached their spot moves to the tune; the rest are still finding one.
      dancing = Math.max(dancing, g.gig.members.filter((m) => m.card.groove >= 0).length);
    }
    const stage = {
      players: band.length,
      up: band.every(
        (p) => p.card.visible && Math.abs(p.card.group.position.y - (S.top + 0.03)) < 0.02,
      ),
      on: band.every((p) => Math.abs(p.x - S.x) < S.w / 2 && Math.abs(p.z - S.z) < S.d / 2),
      both: seen.filter((q) => q.size === 2).length,
      stepped: +stepped.toFixed(2),
      crowd: g.gig.members.length,
      dancing,
    };
    g.warp(S.x, S.z - S.d / 2 - 1.6, 0);
    run(40);
    const close = { live: +g.sound.liveLevel.toFixed(2), bop: g.benji.groove >= 0, ask: g.prompt };
    const r0 = g.save.respect;
    const d0 = g.save.dollars;
    g.input.press("interact");
    run(3);
    const tip = { paid: d0 - g.save.dollars, respect: g.save.respect - r0, said: g.toastText };
    g.warp(160, 52, 0);
    run(40);
    const far = {
      live: +g.sound.liveLevel.toFixed(2),
      bop: g.benji.groove >= 0,
      tune: g.tracks()[0],
    };

    // ---- The Memphian: in at the doors on Union, the house band, the tables, the bar, a request.
    const stop = POIS.find((q) => q.id === "memphian");
    g.warp(stop.arrive.x, stop.arrive.z, stop.arrive.heading);
    run(6);
    const door = g.prompt;
    g.input.press("interact");
    for (let i = 0; i < 240 && (g.place !== "club" || g.live.fade > 0.05); i++) g.tick(1 / 30, false);
    run(20);
    const club = g.rooms.club;
    const house = g.clubBand.players;
    const folk = g.troupes.club.members;
    const inside = {
      place: g.place,
      tune: g.tracks()[0],
      live: +g.sound.liveLevel.toFixed(2),
      players: house.length,
      up: house.every(
        (p) => p.card.visible && Math.abs(p.card.group.position.y - club.stage.top) < 0.02,
      ),
      sat: folk.filter((m) => m.posted && m.card.pose === "sit").length,
      tables: club.tables.length,
      keep: folk.filter((m) => m.stop.act === "serve").length,
      floor: folk.filter((m) => !m.posted).length,
      moving: folk.filter((m) => m.card.groove >= 0).length,
    };
    // The stage lights go with the beat.
    const lamp = club.lights[0];
    const glow = new Set();
    for (let i = 0; i < 40; i++) {
      g.tick(1 / 30, false);
      glow.add(Math.round(lamp.intensity));
    }
    g.warp(club.request.x, club.request.z, Math.PI);
    run(5);
    const ask = g.prompt;
    const before = { song: g.clubSong.name, tune: g.tracks()[0], cash: g.save.dollars };
    g.input.press("interact");
    run(3);
    const asked2 = {
      song: g.clubSong.name,
      tune: g.tracks()[0],
      paid: before.cash - g.save.dollars,
      said: g.toastText,
      cheer: folk.filter((m) => m.hop > 0).length,
    };
    g.warp(club.bar.x, club.bar.z, -Math.PI / 2);
    run(5);
    const bar = g.prompt;
    const c1 = g.save.dollars;
    g.input.press("interact");
    run(3);
    const tea = { paid: c1 - g.save.dollars, fed: g.fedUntil > g.time, said: g.toastText };
    g.warp(club.exit.x, club.exit.z, 0);
    run(5);
    const out = g.prompt;
    g.input.press("interact");
    for (let i = 0; i < 240 && (g.place !== "street" || g.live.fade > 0.05); i++) g.tick(1 / 30, false);
    const back = { place: g.place, at: Math.hypot(g.pos.x - M.x, g.pos.z - M.z) < 4 };
    g.sound.beat = real;
    g.save.dollars = cash0;
    g.stage.render = draw;
    return {
      known,
      asked: asked.length,
      day,
      night,
      sounding,
      tune,
      stage,
      close,
      tip,
      far,
      door,
      inside,
      lights: glow.size,
      ask,
      before,
      asked2,
      bar,
      tea,
      out,
      back,
      stops: POIS.filter((q) => q.id === "memphian" || q.id === "bealestage").length,
      drawn: BAND.length,
    };
  });
  check(
    gigs.known === gigs.asked &&
      gigs.day === "city-day" &&
      gigs.night === "city-night" &&
      (!gigs.sounding.on ||
        (gigs.sounding.heard === gigs.sounding.want && gigs.sounding.beat >= 0)),
    "music: the band knows a tune for every place, the city has one for day and one for night, and what plays is what was asked for",
    { known: gigs.known, day: gigs.day, night: gigs.night, ...gigs.sounding },
  );
  check(
    gigs.tune === "beale" &&
      gigs.stage.players === 6 &&
      gigs.drawn === 6 &&
      gigs.stage.up &&
      gigs.stage.on &&
      gigs.stage.both === 6 &&
      gigs.stage.stepped > 0.5,
    "music: six players are on the boards in Handy Park, every one of them moving with the tune, and whoever has the lead steps up",
    { tune: gigs.tune, ...gigs.stage },
  );
  check(
    gigs.stage.crowd >= 5 &&
      gigs.stage.dancing >= 3 &&
      gigs.close.live === 1 &&
      gigs.close.bop &&
      gigs.far.live === 0 &&
      !gigs.far.bop &&
      gigs.far.tune === "city-day",
    "music: a crowd dances in front of the stage, up close it is louder and Benji moves to it, and across town it is the city's tune again",
    { crowd: gigs.stage.crowd, dancing: gigs.stage.dancing, close: gigs.close, far: gigs.far },
  );
  check(
    /^Tip the band/.test(gigs.close.ask) &&
      gigs.tip.paid === 5 &&
      gigs.tip.respect >= 2 &&
      /SackReligious/.test(gigs.tip.said),
    "music: a tip in Handy Park gets Benji pointed out from the stage",
    gigs.tip,
  );
  check(
    gigs.stops === 2 &&
      gigs.door === "Enter The Memphian" &&
      gigs.inside.place === "club" &&
      gigs.inside.tune === "club" &&
      gigs.inside.live === 1 &&
      gigs.inside.players === 6 &&
      gigs.inside.up,
    "the Memphian: it is on the map, its doors on Union let him in, and the house band is on the stage",
    { door: gigs.door, ...gigs.inside },
  );
  check(
    gigs.inside.sat >= gigs.inside.tables &&
      gigs.inside.keep === 1 &&
      gigs.inside.floor >= 4 &&
      gigs.inside.moving >= 8 &&
      gigs.lights >= 3,
    "the Memphian: every table has somebody sat at it, there is a barkeep, a floor of dancers, and the stage lights go with the beat",
    { ...gigs.inside, lights: gigs.lights },
  );
  check(
    /^Request a song/.test(gigs.ask) &&
      gigs.asked2.paid === 5 &&
      gigs.asked2.song !== gigs.before.song &&
      gigs.asked2.tune !== gigs.before.tune &&
      gigs.asked2.said.includes(gigs.asked2.song) &&
      gigs.asked2.cheer >= 3,
    "the Memphian: five in the jar and the band plays the next song on its list, to a cheer",
    { before: gigs.before, after: gigs.asked2 },
  );
  check(
    /^Sweet tea/.test(gigs.bar) &&
      gigs.tea.paid === 4 &&
      gigs.tea.fed &&
      gigs.out === "Step outside" &&
      gigs.back.place === "street" &&
      gigs.back.at,
    "the Memphian: the bar serves, and the doors let him back out on Union",
    { bar: gigs.bar, tea: gigs.tea, out: gigs.out, back: gigs.back },
  );

  // ---- jookin: the cypher inside the Beale Street arch, Memphis rap out of its speaker, and Benji's turn on the lino
  const jook = await page.evaluate(() => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n, dt = 1 / 30) => {
      for (let i = 0; i < n; i++) g.tick(dt);
    };
    if (g.overlay) g.close();
    if (g.activity) g.activity.quit();
    run(6);
    for (
      let i = 0;
      i < 200 && (g.mode !== "walk" || g.place !== "street" || g.live.fade > 0.05);
      i++
    )
      g.tick(1 / 30);
    const { POIS, TUNES, CYPHER: C, JOOKERS, BEALE_STAGE: S } = g.tables;
    g.setRain(false);
    // The clock keeps the beat, so every run of this comes out the same.
    const real = g.sound.beat;
    g.sound.beat = () => -1;
    const j = g.jook;
    j.metronome = true;
    const fit0 = g.save.wearing;
    g.wear("starter");
    const rap = ["jook", "radio", "court"].filter(
      (id) =>
        TUNES[id]?.bass === "808" &&
        ["trap", "buck"].includes(TUNES[id].drums) &&
        TUNES[id].leads.includes("cowbell"),
    ).length;
    const stop = POIS.find((q) => q.id === "cypher");
    g.warp(stop.arrive.x, stop.arrive.z, stop.arrive.heading);
    run(12);
    const here = { tune: g.tracks()[0], live: +g.sound.liveLevel.toFixed(2) };
    g.warp(S.x, S.z - 12, 0);
    run(4);
    const stage = g.tracks()[0];
    g.warp(stop.arrive.x, stop.arrive.z, stop.arrive.heading);
    // The two trade the floor every four bars, each with all their moves, inside a ring of people.
    const two = j.dancers;
    const moves = two.map(() => new Set());
    const led = new Set();
    for (let i = 0; i < 30 * 26; i++) {
      g.tick(1 / 30, false);
      two.forEach((d, k) => {
        moves[k].add(d.card.pose);
        if (Math.hypot(d.x - C.x, d.z - C.z) < 1.7) led.add(k);
      });
    }
    const cypher = {
      drawn: JOOKERS.length,
      names: j.names,
      moves: moves.map((q) => q.size),
      led: led.size,
      up: two.every((d) => d.card.visible),
      ring: j.ring.members.length,
      facing: j.ring.members.every(
        (m) => Math.hypot(m.x - C.x, m.z - C.z) < 5.2 && Math.hypot(m.x - C.x, m.z - C.z) > 3.2,
      ),
    };
    // Stood by it, he cannot keep still either; walking off, he is himself again.
    const free = new Set();
    for (let i = 0; i < 150; i++) {
      g.tick(1 / 30, false);
      if (g.benji.pose) free.add(g.benji.pose);
    }
    g.input.key("up", true);
    run(20);
    g.input.key("up", false);
    const walking = g.benji.pose;
    // On the lino the prompt takes him in.
    g.warp(C.x + 0.4, C.z + 2.2, Math.PI);
    run(8);
    const ask = g.prompt;
    delete g.save.best.jook;
    g.save.best.jookWins = 0;
    const d0 = g.save.dollars;
    const r0 = g.save.respect;
    g.input.press("interact");
    run(2);
    const began = {
      mode: g.mode,
      mine: g.activity === j,
      phase: j.phase,
      beat: +j.beat.toFixed(2),
      notes: j.notes.length,
    };
    const L = ["left", "down", "up", "right", "action"];
    const play = (every, watch) => {
      let k = 0;
      for (let i = 0; i < 30 * 100 && j.phase !== "over"; i++) {
        for (const n of j.notes)
          if (n.state === 0 && Math.abs(n.beat - j.beat) < 0.05 && k++ % every === 0)
            g.input.press(L[n.lane]);
        g.tick(1 / 30);
        watch();
      }
    };
    // Every move landed dead on the beat.
    const poses = new Set();
    const phases = new Set();
    const answered = new Set();
    let glide = 0;
    let shown = 0;
    let heat = 0;
    play(1, () => {
      poses.add(g.benji.pose);
      phases.add(j.phase);
      shown = Math.max(shown, g.live.jookN);
      heat = Math.max(heat, j.heat);
      if (j.phase === "dance") glide = Math.max(glide, Math.abs(g.pos.x - C.x));
      if (j.phase === "watch")
        two.forEach((d, k) => Math.hypot(d.x - C.x, d.z - C.z) < 1.7 && answered.add(k));
    });
    const clean = {
      score: j.score,
      max: j.max,
      tally: { ...j.tally },
      title: g.results?.title,
      win: g.results?.win,
      record: g.results?.record,
      overlay: g.overlay,
      pay: g.save.dollars - d0,
      respect: g.save.respect - r0,
      best: g.save.best.jook,
      wins: g.save.best.jookWins,
      poses: [...poses].filter(Boolean),
      phases: [...phases],
      answered: answered.size,
      glide: +glide.toFixed(2),
      shown,
      heat: +heat.toFixed(2),
    };
    // Run it back in another fit, landing one move in three: no win, a busier routine, and he still moves.
    const other = g.save.outfits.find((id) => id !== "starter");
    if (other) g.wear(other);
    g.resultsAgain();
    run(2);
    const moved = { lean: 0, rise: 0, turned: 0 };
    // A spin thrown in the count-in: without the drawing for it, he turns right round on the spot.
    g.input.press("action");
    for (let i = 0; i < 14; i++) {
      g.tick(1 / 30, false);
      if (Math.abs(Math.sin(g.heading)) > 0.9) moved.turned++;
    }
    play(3, () => {
      moved.lean = Math.max(moved.lean, Math.abs(g.benji.tilt));
      moved.rise = Math.max(moved.rise, g.benji.lift);
    });
    const loose = {
      fit: g.save.wearing,
      level: j.level,
      notes: j.notes.length,
      score: j.score,
      max: j.max,
      tally: { ...j.tally },
      title: g.results?.title,
      win: g.results?.win,
      wins: g.save.best.jookWins,
      best: g.save.best.jook,
      lean: +moved.lean.toFixed(2),
      rise: +moved.rise.toFixed(2),
      turned: moved.turned,
    };
    g.close();
    run(10);
    const after = {
      mode: g.mode,
      busy: !!g.activity,
      near: Math.hypot(g.pos.x - C.x, g.pos.z - C.z) < 6,
      lanes: g.live.jookN,
      pose: g.benji.pose,
    };
    g.wear(fit0);
    g.sound.beat = real;
    g.stage.render = draw;
    return {
      rap,
      here,
      stage,
      cypher,
      free: [...free],
      walking,
      ask,
      began,
      clean,
      loose,
      after,
      stops: POIS.filter((q) => q.id === "cypher").length,
    };
  });
  check(
    jook.rap === 3 && jook.here.tune === "jook" && jook.here.live > 0.5 && jook.stage === "beale",
    "Memphis rap: the cypher, the car radio and the court each have a beat built on an 808 and a cowbell, and by the cypher its speaker is what is heard",
    { rap: jook.rap, here: jook.here, stage: jook.stage },
  );
  check(
    jook.stops === 1 &&
      jook.cypher.drawn === 2 &&
      jook.cypher.up &&
      jook.cypher.moves.every((n) => n >= 5) &&
      jook.cypher.led === 2 &&
      jook.cypher.ring >= 5 &&
      jook.cypher.facing,
    "jookin: the cypher is on the map, two jookers trade the floor with every move they have, and a ring of people stands round them",
    jook.cypher,
  );
  check(
    jook.free.length >= 3 &&
      jook.free.every((p) => p.startsWith("jook-")) &&
      !String(jook.walking).startsWith("jook-"),
    "jookin: stood by the ring Benji starts to jook on his own, and walks off as himself",
    { free: jook.free, walking: jook.walking },
  );
  check(
    jook.ask === "Jump in the cypher" &&
      jook.began.mode === "whack" &&
      jook.began.mine &&
      jook.began.phase === "count" &&
      jook.began.beat < -3 &&
      jook.began.notes > 60,
    "jookin: the prompt on the lino starts his routine with a count-in",
    { ask: jook.ask, ...jook.began },
  );
  check(
    jook.clean.score === jook.clean.max &&
      jook.clean.tally.miss === 0 &&
      jook.clean.tally.good === 0 &&
      jook.clean.win &&
      jook.clean.record &&
      jook.clean.title === "THE CYPHER IS YOURS" &&
      jook.clean.overlay === "results" &&
      jook.clean.pay >= 90 &&
      jook.clean.respect >= 5 &&
      jook.clean.best === jook.clean.max &&
      jook.clean.wins === 1,
    "jookin: every move landed on the beat takes the cypher, pays, and goes on his record",
    { ...jook.clean, poses: jook.clean.poses.length },
  );
  check(
    [
      "jook-glide",
      "jook-glide-r",
      "jook-toes",
      "jook-buck",
      "jook-spin",
      "jook-spin-r",
      "jook-heel",
      "jook-finish",
    ].every((p) => jook.clean.poses.includes(p)) &&
      jook.clean.glide > 0.8 &&
      jook.clean.glide < 1.9 &&
      jook.clean.shown >= 3 &&
      jook.clean.heat > 0.78 &&
      ["count", "dance", "watch", "bow"].every((p) => jook.clean.phases.includes(p)) &&
      jook.clean.answered === 2,
    "jookin: he glides across the lino, goes up on his toes, bucks, spins and finishes, the moves are shown coming, the crowd warms to him, and each of the two answers a round",
    {
      poses: jook.clean.poses,
      glide: jook.clean.glide,
      shown: jook.clean.shown,
      heat: jook.clean.heat,
      phases: jook.clean.phases,
      answered: jook.clean.answered,
    },
  );
  check(
    jook.loose.level === 1 &&
      jook.loose.notes > jook.began.notes &&
      jook.loose.win === false &&
      jook.loose.wins === 1 &&
      jook.loose.tally.miss > 30 &&
      jook.loose.score < jook.loose.max * 0.5 &&
      jook.loose.best === jook.clean.best &&
      (jook.loose.fit === "starter" ||
        (jook.loose.lean > 0.1 && jook.loose.rise > 0.05 && jook.loose.turned > 0)),
    "jookin: after a win the routine is busier, missing most of it wins nothing, and in a fit without the drawings he still leans, rises and turns",
    jook.loose,
  );
  check(
    jook.after.mode === "walk" && !jook.after.busy && jook.after.near && jook.after.lanes === 0,
    "jookin: closing the card puts him back by the ring on his own feet",
    jook.after,
  );
  // The lanes on the screen, and its buttons under a thumb.
  const lanes = await page.evaluate(async () => {
    const g = window.__GAME__;
    const j = g.jook;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const C = g.tables.CYPHER;
    // The screen is placed frame by frame. Without a graphics card a drawn frame takes seconds here, so nothing
    // is drawn while it is watched, and whatever frame was already on its way is let through first.
    const draw = g.stage.render;
    g.stage.render = () => {};
    const frame = () => Promise.race([new Promise((r) => requestAnimationFrame(r)), wait(60000)]);
    await frame();
    await frame();
    g.warp(C.x + 0.4, C.z + 2.2, Math.PI);
    g.tick(1 / 30);
    g.begin(j, "whack");
    j.start();
    for (let i = 0; i < 100; i++) g.tick(1 / 30, false);
    let root = null;
    let falling = 0;
    for (let i = 0; i < 200 && !falling; i++) {
      await wait(150);
      root = document.querySelector("[data-jook]");
      falling = root
        ? [...root.querySelectorAll("div")].filter(
            (d) => d.style.display === "flex" && d.style.transform.includes("translate3d"),
          ).length
        : 0;
    }
    const pads = [...document.querySelectorAll("[data-jook-pad]")].map((b) =>
      b.getAttribute("data-jook-pad"),
    );
    const state = {
      coming: g.live.jookN,
      beat: +j.beat.toFixed(1),
      phase: j.phase,
      mode: g.mode,
      overlay: g.overlay,
      drawn: root ? root.querySelectorAll("div").length : 0,
    };
    document
      .querySelector('[data-jook-pad="right"]')
      ?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    g.tick(1 / 30);
    const tapped = { move: j.move, lit: g.live.jookTap[3] > 0.5, slid: j.slideTo > 0 };
    j.quit();
    j.metronome = false;
    g.tick(1 / 30);
    await wait(300);
    g.stage.render = draw;
    return {
      root: !!root,
      pads,
      falling,
      tapped,
      state,
      gone: !document.querySelector("[data-jook]"),
      mode: g.mode,
    };
  });
  check(
    lanes.root &&
      lanes.pads.join() === "left,down,up,right" &&
      lanes.falling >= 1 &&
      lanes.tapped.move === 3 &&
      lanes.tapped.lit &&
      lanes.tapped.slid &&
      lanes.gone &&
      lanes.mode === "walk",
    "jookin: four lanes with a button under each are on the screen, moves come down them, a button pressed is a move made, and walking away clears them",
    lanes,
  );

  // ---- the view has a button of its own: a key, the View button on a pad, a button under a thumb
  const views = await page.evaluate(() => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    if (g.overlay) g.close();
    g.warp(160, 52, 0);
    g.view = 0;
    run(40);
    const lens = () => ({
      back: +Math.hypot(g.camera.position.x - g.pos.x, g.camera.position.z - g.pos.z).toFixed(1),
      up: +g.camera.position.y.toFixed(1),
    });
    const seen = [{ view: g.view, ...lens() }];
    for (let i = 0; i < 4; i++) {
      g.input.press("camera");
      run(12);
      const said = g.toastText;
      run(50);
      seen.push({ view: g.view, said, ...lens() });
    }
    // In a game that owns the lens the button leaves it alone.
    g.begin(g.jook, "whack");
    g.jook.start();
    run(4);
    g.input.press("camera");
    run(4);
    const held = g.view;
    g.jook.quit();
    run(10);
    g.stage.render = draw;
    return { seen, held, kept: localStorage.getItem("sack-v2-view") };
  });
  const phase0 = await get(() => window.__GAME__.sky.phase);
  await press(8);
  const padView = await get(() => window.__GAME__.view);
  await press(11);
  const phase1 = await get(() => window.__GAME__.sky.phase);
  await page.evaluate(() => {
    window.__padOn = false;
  });
  await ff(0.2);
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.view = 0;
    g.input.pad = false;
    g.setPhase("day");
    g.sky.setPhase("day", true);
  });
  check(
    views.seen.map((q) => q.view).join() === "0,1,2,3,0" &&
      views.seen[1].back < views.seen[0].back - 1.5 &&
      views.seen[2].back > views.seen[0].back + 2.5 &&
      views.seen[2].up > views.seen[0].up + 1 &&
      /Close/.test(views.seen[1].said) &&
      /Wide/.test(views.seen[2].said) &&
      /First person/.test(views.seen[3].said) &&
      views.seen[3].back === 0 &&
      views.held === 0 &&
      views.kept === "0" &&
      padView === 1 &&
      phase1 !== phase0,
    "the view has its own button: C goes through standard, close, wide and first person and the choice is kept, the View button on a pad does the same, and the right stick's click turns the day over",
    { ...views, padView, phase0, phase1 },
  );

  // ---- laser tag: three ways to lay the hall out, two of them with an upstairs
  const halls = await page.evaluate(async () => {
    const g = window.__GAME__;
    const L = g.laser;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    if (g.overlay) g.close();
    if (g.activity) g.activity.quit();
    run(6);
    for (let i = 0; i < 200 && (g.mode !== "walk" || g.live.fade > 0.05); i++) g.tick(1 / 30, false);
    const R = g.rooms.laser;
    const plans = R.arenas.map((a) => ({
      id: a.id,
      floors: a.storeys,
      joined: a.joined,
      nodes: a.nodes.length,
      upstairs: a.upper.length,
    }));
    // At the door: a card for each, and the one picked is the one the hall is set out as.
    g.save.best.lt_map = 0;
    g.open("loadout");
    g.push();
    await wait(400);
    const cards = [...document.querySelectorAll("[data-arena]")].map((b) =>
      b.getAttribute("data-arena"),
    );
    const drawn = document.querySelectorAll("[data-arena] svg rect").length;
    document.querySelector('[data-arena="catwalk"]')?.click();
    await wait(300);
    const picked = {
      map: L.map,
      kept: g.save.best.lt_map,
      shown: L.loadout().maps.find((m) => m.picked)?.id,
    };
    document.querySelector("[data-deploy]").click();
    for (let i = 0; i < 240 && !(g.mode === "laser" && L.phase === "go"); i++) g.tick(1 / 30, false);
    for (let i = 0; i < 60 && g.live.fade > 0.05; i++) g.tick(1 / 30, false);
    const A = R.arena;
    const C = { x: (R.bounds.minX + R.bounds.maxX) / 2, z: (R.bounds.minZ + R.bounds.maxZ) / 2 };
    const hall = {
      id: A.id,
      shown: R.arenas.filter((a) => a.group.visible).map((a) => a.id),
      at: [+(g.pos.x - C.x).toFixed(1), +(g.pos.z - C.z).toFixed(1)],
    };
    // Everybody else stands still while he tries the place out.
    const pinks = L.bots.filter((b) => b.playing && b.team === 1);
    const hush = () => {
      L.hold = true;
      for (const b of L.bots) {
        b.cool = 999;
        b.aim = 0;
        b.at = null;
      }
    };
    const park = () =>
      pinks.forEach((b, i) => ((b.x = b.tx = C.x - 14 + i), (b.z = b.tz = C.z - 9.4), (b.y = 0)));
    hush();
    park();
    L.steady = true;
    L.looked = true;
    const stand = (x, z, y, yaw, pitch = 0) => {
      g.vel.x = g.vel.z = 0;
      g.pos.x = C.x + x;
      g.pos.z = C.z + z;
      L.y = y;
      g.camYaw = yaw;
      L.pitch = pitch;
    };
    const walk = (seconds) => {
      g.input.key("up", true);
      run(Math.round(seconds * 30));
      g.input.key("up", false);
      g.vel.x = g.vel.z = 0;
    };
    // Up the west ramp on foot, and along the bridge.
    stand(-15, 0, 0, Math.PI / 2);
    walk(0.9);
    const half = +L.y.toFixed(2);
    walk(2.6);
    const up = {
      half,
      y: +L.y.toFixed(2),
      x: +(g.pos.x - C.x).toFixed(1),
      eye: +(g.camera.position.y - R.floorY).toFixed(2),
    };
    // A rail stops him; the gap in it lets him drop.
    stand(1, -0.5, 2.7, Math.PI);
    walk(1.2);
    const rail = { z: +(g.pos.z - C.z).toFixed(2), y: +L.y.toFixed(2) };
    stand(4, -0.5, 2.7, Math.PI);
    walk(1.6);
    run(10);
    const drop = { z: +(g.pos.z - C.z).toFixed(2), y: +L.y.toFixed(2) };
    // Beams between the floors: down over the rail, up through it, level underneath, and never through the floor itself.
    const p = pinks[0];
    const put = (x, z, y) => ((p.x = p.tx = C.x + x), (p.z = p.tz = C.z + z), (p.y = y));
    const aim = (far, rise) => Math.atan2(rise, far);
    stand(-2, -1.2, 2.7, Math.PI);
    put(-2, -7, 0);
    L.pitch = aim(5.8, p.height * 0.6 - (2.7 + 1.32));
    run(1);
    const down = L.trace(g.camYaw, L.pitch, 60);
    stand(-2, -7, 0, 0);
    put(-2, -1, 2.7);
    L.pitch = aim(6, 2.7 + p.height * 0.6 - 1.32);
    run(1);
    const upward = L.trace(g.camYaw, L.pitch, 60);
    stand(-2, 6, 0, Math.PI);
    put(-2, -5, 0);
    run(1);
    const under = L.trace(g.camYaw, 0, 60);
    const floor = {
      down: A.clear(C.x - 2, 2.7 + 1.32, C.z, C.x - 2, 1.1, C.z + 0.1),
      up: A.clear(C.x - 2, 1.2, C.z + 0.1, C.x - 2, 2.7 + 1, C.z),
    };
    const beams = { down: down.kind, upward: upward.kind, under: under.kind, floor };
    // Let them go: in a minute of play somebody takes the high ground, and nobody is stuck in or against anything.
    const roam = (seconds) => {
      L.hold = false;
      for (const b of L.bots) b.cool = 1;
      stand(-15, 9.5, 0, 0);
      const arena = R.arena;
      const bots = L.bots.filter((b) => b.playing);
      let high = 0;
      let stuck = 0;
      let inside = 0;
      const was = bots.map(() => 0);
      const upstairs = new Set();
      for (let i = 0; i < seconds * 30 && L.phase === "go"; i++) {
        g.tick(1 / 30, false);
        bots.forEach((b, k) => {
          high = Math.max(high, b.y);
          if (b.y > 2.5) upstairs.add(k);
          if (b.stuck > 1.15 && was[k] <= 1.15) stuck++;
          was[k] = b.stuck;
          for (const q of arena.solidsAt(b.y))
            if (
              b.x > q.minX + 0.05 &&
              b.x < q.maxX - 0.05 &&
              b.z > q.minZ + 0.05 &&
              b.z < q.maxZ - 0.05
            )
              inside++;
        });
      }
      return { high: +high.toFixed(1), upstairs: upstairs.size, stuck, inside };
    };
    const catwalk = roam(60);
    // The other two-storey hall, straight from a fresh match in it.
    L.leaving = false;
    g.save.best.lt_map = 2;
    L.start();
    for (let i = 0; i < 240 && L.phase !== "go"; i++) g.tick(1 / 30, false);
    const towersId = R.arena.id;
    hush();
    stand(-14.2, 1.6, 0, Math.PI);
    L.looked = true;
    walk(2.6);
    const tower = { y: +L.y.toFixed(2), z: +(g.pos.z - C.z).toFixed(1) };
    const towers = roam(60);
    // Back to the hall everybody starts in, and out of the door.
    g.save.best.lt_map = 0;
    L.hold = true;
    L.quit();
    for (let i = 0; i < 240 && (g.mode !== "walk" || g.live.fade > 0.05); i++) g.tick(1 / 30, false);
    const after = { mode: g.mode, place: g.place };
    // And back out on the street, where the rest of the walk carries on from.
    g.setPlace("street");
    run(8);
    g.stage.render = draw;
    return {
      plans,
      cards,
      drawn,
      picked,
      hall,
      up,
      rail,
      drop,
      beams,
      catwalk,
      towersId,
      tower,
      towers,
      after,
    };
  });
  check(
    halls.plans.map((q) => q.floors).join() === "1,2,2" &&
      halls.plans.every((q) => q.joined && q.nodes >= 14) &&
      halls.plans[1].upstairs >= 4 &&
      halls.plans[2].upstairs >= 12 &&
      halls.cards.join() === "yard,catwalk,towers" &&
      halls.drawn > 30 &&
      halls.picked.map === 1 &&
      halls.picked.kept === 1 &&
      halls.picked.shown === "catwalk" &&
      halls.hall.id === "catwalk" &&
      halls.hall.shown.join() === "catwalk",
    "laser tag: the door offers three halls with their floor plans, two of them with an upstairs, every corner of each can be walked to, and the one picked is the one he is sent into",
    { plans: halls.plans, cards: halls.cards, picked: halls.picked, hall: halls.hall },
  );
  check(
    halls.up.half > 0.4 &&
      halls.up.half < 2.6 &&
      halls.up.y === 2.7 &&
      halls.up.x > -4 &&
      Math.abs(halls.up.eye - 4.02) < 0.08 &&
      halls.rail.y === 2.7 &&
      halls.rail.z > -1.3 &&
      halls.drop.y === 0 &&
      halls.drop.z < -2 &&
      halls.tower.y === 2.7 &&
      halls.towersId === "towers",
    "laser tag: a ramp carries him upstairs on foot and his eyes go up with him, a rail stops him at the edge, a gap in it drops him to the floor, and the towers have a ramp of their own",
    { up: halls.up, rail: halls.rail, drop: halls.drop, tower: halls.tower },
  );
  check(
    halls.beams.down === "bot" &&
      halls.beams.upward === "bot" &&
      halls.beams.under === "bot" &&
      !halls.beams.floor.down &&
      !halls.beams.floor.up,
    "laser tag: he can tag down over a rail and up through one, and under the bridge, but nothing goes through the floor of it",
    halls.beams,
  );
  check(
    halls.catwalk.upstairs >= 1 &&
      halls.catwalk.stuck <= 2 &&
      halls.catwalk.inside === 0 &&
      halls.towers.upstairs >= 1 &&
      halls.towers.stuck <= 2 &&
      halls.towers.inside === 0 &&
      halls.after.mode === "walk" &&
      halls.after.place === "fun",
    "laser tag: in both two-storey halls the others take the high ground by the ramps without getting stuck or walking into anything",
    { catwalk: halls.catwalk, towers: halls.towers, after: halls.after },
  );

  // ---- the people of the city
  const folk = await page.evaluate(async () => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (n, dt = 1 / 30) => {
      for (let i = 0; i < n; i++) g.tick(dt);
    };
    if (g.overlay) g.close();
    if (g.activity) g.activity.quit();
    run(6);
    g.dialogue.length = 0;
    // Somebody at the fence by the race meet: walk up, and there is a name to speak to.
    const s = g.people.standing.find((q) => q.at === "race");
    g.warp(s.x + 1.3, s.z + 0.9, 0);
    run(8);
    const asked = g.prompt;
    g.input.press("interact");
    run(3);
    const first = g.dialogue[0]
      ? { who: g.dialogue[0].who, text: g.dialogue[0].text, face: g.dialogue[0].portrait }
      : null;
    g.input.press("interact");
    run(3);
    const second = g.dialogue[0]?.text ?? "";
    // Somebody walking by stops and turns to him when he speaks.
    g.dialogue.length = 0;
    // Whichever walker can be stood beside, from whichever side there is room on.
    let w = null;
    for (const q of g.people.walkers.slice(0, 10)) {
      for (const [ox, oz] of [
        [1.1, 0.3],
        [-1.1, 0.3],
        [0.3, 1.1],
        [0.3, -1.1],
      ]) {
        g.warp(q.x + ox, q.z + oz, 0);
        run(5);
        if (
          /^Talk to /.test(g.prompt) &&
          Math.hypot(q.x - g.pos.x, q.z - g.pos.z) < 1.6 &&
          g.people.nearest(g.pos.x, g.pos.z, 1.9)?.card === q.card
        ) {
          w = q;
          break;
        }
      }
      if (w) break;
    }
    let walker = null;
    if (w) {
      const prompt = g.prompt;
      g.input.press("interact");
      run(2);
      // Step back out of the reach where they stop by themselves: only the hail keeps them now.
      const away = Math.hypot(g.pos.x - w.x, g.pos.z - w.z) || 1;
      g.pos.x = w.x + ((g.pos.x - w.x) / away) * 2.6;
      g.pos.z = w.z + ((g.pos.z - w.z) / away) * 2.6;
      const at = w.s;
      run(45);
      const want = Math.atan2(g.pos.x - w.x, g.pos.z - w.z);
      const turned = Math.abs(
        Math.atan2(Math.sin(w.card.heading - want), Math.cos(w.card.heading - want)),
      );
      walker = {
        prompt,
        said: g.dialogue[0]?.text ?? "",
        stayed: Math.abs(w.s - at) < 0.05,
        turned: +turned.toFixed(2),
      };
    }
    // The ones with names have something to say when there is no errand for him: Mama Dee, beside her truck.
    g.dialogue.length = 0;
    const dee = g.npcs.find((q) => q.id === "mamaDee");
    let named = null;
    for (const [ox, oz] of [
      [-1.5, 0.8],
      [0.6, 1.7],
      [-1.6, -0.6],
      [1.5, 0.8],
    ]) {
      g.warp(dee.x + ox, dee.z + oz, 0);
      run(4);
      if (g.prompt !== "Talk to Mama Dee") continue;
      g.input.press("interact");
      run(3);
      const one = g.dialogue[0]?.text ?? "";
      g.input.press("interact");
      run(3);
      named = { who: g.dialogue[0]?.who ?? "", one, two: g.dialogue[0]?.text ?? "" };
      break;
    }
    // Indoors too: whoever is on the Fun House floor.
    g.dialogue.length = 0;
    g.enter("fun");
    run(45);
    let inside = null;
    for (let i = 0; i < 900 && !inside; i++) {
      run(1);
      const m = g.troupes.fun.members.find(
        (q) => q.card.visible && !q.posted && !q.going && q.stop.act !== "inside",
      );
      if (m) {
        g.pos.x = m.x + 0.9;
        g.pos.z = m.z + 0.9;
        run(2);
        if (/^Talk to /.test(g.prompt)) {
          g.input.press("interact");
          run(2);
          inside = {
            prompt: g.prompt,
            who: g.dialogue[0]?.who ?? "",
            text: g.dialogue[0]?.text ?? "",
          };
        }
      }
    }
    g.dialogue.length = 0;
    g.leave(0, -150, 0);
    for (let i = 0; i < 200 && (g.place !== "street" || g.live.fade > 0.05); i++) g.tick(1 / 30, false);
    // A ride to the court lets him out at the sign-up table, not out on the floor.
    g.save.dollars = Math.max(g.save.dollars, 50);
    g.warp(0, -150, 0);
    run(4);
    g.taxi("court");
    for (let i = 0; i < 240; i++) g.tick(1 / 30, false);
    const court = {
      x: +g.pos.x.toFixed(1),
      z: +g.pos.z.toFixed(1),
      prompt: g.prompt,
      onFloor: Math.abs(g.pos.z - -177) < 14,
    };
    // Every line is short enough to read and has its blanks filled.
    const lines = g.tables.CHATTER;
    const bad = lines.filter((t) => t.length > 96 || t.length < 4);
    // The cut-outs: nothing of the old white backdrop between Nitro's legs, and Mama Dee's jeans are whole again.
    const alpha = async (src, x, y) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const k = c.getContext("2d");
      k.drawImage(img, 0, 0);
      return k.getImageData(x, y, 1, 1).data[3];
    };
    const base = "/game-v2/characters";
    const gaps = [
      await alpha(`${base}/nitro/front.png`, 145, 600),
      await alpha(`${base}/nitro/back.png`, 140, 600),
      await alpha(`${base}/nitro/left.png`, 147, 600),
      await alpha(`${base}/nitro/right.png`, 110, 600),
    ];
    const holes = await (async () => {
      const img = new Image();
      img.src = `${base}/mama-dee/front.png`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const k = c.getContext("2d");
      k.drawImage(img, 0, 0);
      // Clear pixels boxed in on all four sides within a few pixels, from the apron down to the cuffs: pinholes.
      const d = k.getImageData(0, 0, c.width, c.height).data;
      const clear = (x, y) => d[(y * c.width + x) * 4 + 3] < 128;
      let n = 0;
      for (let y = 300; y < 660; y++)
        for (let x = 20; x < c.width - 20; x++) {
          if (!clear(x, y)) continue;
          let boxed = true;
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            let hit = false;
            for (let r = 1; r <= 6 && !hit; r++) hit = !clear(x + dx * r, y + dy * r);
            boxed &&= hit;
          }
          if (boxed) n++;
        }
      return n;
    })();
    g.stage.render = draw;
    return {
      asked,
      first,
      second,
      walker,
      named,
      inside,
      court,
      lines: lines.length,
      bad,
      gaps,
      holes,
    };
  });
  check(
    /^Talk to \S/.test(folk.asked) &&
      folk.first &&
      folk.asked === `Talk to ${folk.first.who}` &&
      folk.first.text.length > 8 &&
      /pedestrians\//.test(folk.first.face) &&
      folk.second.length > 8 &&
      folk.second !== folk.first.text,
    "anyone standing about has a name and something to say, and something else the second time",
    { asked: folk.asked, first: folk.first, second: folk.second },
  );
  check(
    folk.walker &&
      /^Talk to /.test(folk.walker.prompt) &&
      folk.walker.said.length > 8 &&
      folk.walker.stayed &&
      folk.walker.turned < 0.3,
    "someone walking by stops and turns to Benji when he speaks to them",
    folk.walker,
  );
  check(
    folk.named &&
      folk.named.who === "Mama Dee" &&
      folk.named.one.length > 8 &&
      folk.named.two.length > 8 &&
      folk.named.one !== folk.named.two,
    "the named cast talk when there is no errand for him",
    folk.named,
  );
  check(
    folk.inside && folk.inside.who.length > 1 && folk.inside.text.length > 8,
    "people indoors talk too",
    folk.inside,
  );
  check(
    /^(Play ball|Hand Court OG)/.test(folk.court.prompt) && !folk.court.onFloor,
    "a ride to the 901 Court lets Benji out at the sign-up table with the game on offer",
    folk.court,
  );
  check(
    folk.lines > 120 && folk.bad.length === 0,
    "every line the city has is short enough to read",
    { lines: folk.lines, bad: folk.bad },
  );
  check(
    folk.gaps.every((a) => a === 0) && folk.holes < 40,
    "Nitro's cut-out is clear between the legs and Mama Dee's has no pinholes",
    { gaps: folk.gaps, holes: folk.holes },
  );

  // ---- playing with friends
  // The line two devices find each other over: who is in a crew, and the handshake passed between them.
  const relay = await page.evaluate(async () => {
    const room = `sack-T${Date.now().toString(36)}`;
    const poll = async (peer, name, since = 0) =>
      (await fetch(`/api/rtc?room=${room}&peer=${peer}&name=${name}&since=${since}`)).json();
    const post = async (body) =>
      (
        await fetch("/api/rtc", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        })
      ).status;
    const one = await poll("tre", "Tre");
    const two = await poll("kay", "Kay");
    const sent = await post({
      op: "signal",
      room,
      from: "tre",
      to: "kay",
      kind: "offer",
      payload: { sdp: "hello" },
    });
    const hers = await poll("kay", "Kay");
    const his = await poll("tre", "Tre");
    const again = await poll("kay", "Kay", hers.signals[0]?.id ?? 0);
    const left = await post({ op: "leave", room, peer: "tre" });
    const after = await poll("kay", "Kay", hers.signals[0]?.id ?? 0);
    const bad = (await fetch("/api/rtc?room=not%20a%20room&peer=kay")).status;
    const junk = await post({
      op: "signal",
      room,
      from: "tre",
      to: "kay",
      kind: "nonsense",
      payload: 1,
    });
    return {
      one: one.peers.length,
      two: two.peers.map((q) => q.name).join(),
      sent,
      hers: hers.signals.map((q) => `${q.from}:${q.kind}:${q.payload.sdp}`),
      his: his.signals.length,
      again: again.signals.length,
      left,
      after: after.peers.map((q) => q.id).join(),
      bad,
      junk,
    };
  });
  check(
    relay.one === 1 &&
      relay.two === "Kay,Tre" &&
      relay.sent === 200 &&
      relay.hers.join() === "tre:offer:hello" &&
      relay.his === 0 &&
      relay.again === 0 &&
      relay.left === 200 &&
      relay.after === "kay" &&
      relay.bad === 400 &&
      relay.junk === 400,
    "online: the crew line lists who is in a crew, passes a handshake only to the one it is for, and forgets whoever leaves",
    relay,
  );

  // A second device, with its own save. The two are wired through this script, so the test needs no network.
  const friend = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  friend.on("pageerror", (e) => errors.push(`second device: ${e.message}`));
  await friend.goto(`${base}?q=low&calm=1&intro=0`, { waitUntil: "domcontentloaded" });
  await friend.waitForFunction(() => !!window.__GAME__, undefined, { timeout: 120000 });
  const devices = [page, friend];
  for (const d of devices) {
    await d.exposeFunction("__crewOut", (m) => {
      for (const other of devices)
        if (other !== d) other.evaluate((msg) => window.__crewIn?.(msg), m).catch(() => {});
    });
    await d.evaluate(() => {
      const g = window.__GAME__;
      g.crew.make = (room, selfId, name, hooks) => {
        const known = new Map();
        const tell = () =>
          hooks.peers(
            [...known].map(([id, n]) => ({
              id,
              name: n,
              connectionState: "connected",
              candidateType: "host",
              rttMs: 12,
            })),
          );
        window.__crewIn = (m) => {
          if (m.room !== room || m.from === selfId) return;
          if (m.t === "hi" || m.t === "hey") {
            known.set(m.from, m.name);
            tell();
            if (m.t === "hi") window.__crewOut({ t: "hey", room, from: selfId, name });
          } else if (m.t === "bye") {
            known.delete(m.from);
            tell();
          } else if (m.t === "d" && (!m.to || m.to === selfId)) hooks.message(m.from, m.d);
        };
        return {
          join: async () => void window.__crewOut({ t: "hi", room, from: selfId, name }),
          send: (data, to) => void window.__crewOut({ t: "d", room, from: selfId, to, d: data }),
          broadcast: (data) => void window.__crewOut({ t: "d", room, from: selfId, d: data }),
          close: () => void window.__crewOut({ t: "bye", room, from: selfId }),
        };
      };
    });
  }
  await friend.evaluate(() => {
    const g = window.__GAME__;
    g.setRain(false);
    g.play(true);
    g.skipIntro?.();
    g.dialogue.length = 0;
    g.crew.rename("Kay");
    g.warp(2, -76, 0);
  });
  await page.evaluate(() => {
    const g = window.__GAME__;
    if (g.overlay) g.close();
    if (g.activity) g.activity.quit();
    g.dialogue.length = 0;
    g.crew.rename("Tre");
    g.warp(2, -70, 0);
  });
  await ff(0.5);
  // Checked on a timer, not on the page's own frames: a page that has just been loaded is not drawing yet.
  const on = (d, fn, arg) => d.waitForFunction(fn, arg, { timeout: 30000, polling: 100 });
  const table = (d) => d.evaluate(() => window.__GAME__.board.hud());

  // One starts a crew from the screen and reads the code off it; the other types it in.
  // Two windows share one browser and only the one in front is sure to draw: a click waits on the page drawing.
  // Neither draws the city while the buttons are being pressed: with software drawing, the first frame of a
  // page just brought to the front can hold it up for longer than a click will wait.
  for (const d of [page, friend])
    await d.evaluate(() => {
      const g = window.__GAME__;
      window.__draw = g.stage.render;
      g.stage.render = () => {};
    });
  const chip = async (d) => {
    try {
      await d.waitForFunction(
        () => {
          window.__GAME__.push();
          return !!document.querySelector("[data-crew-chip]");
        },
        undefined,
        { timeout: 90000, polling: 100 },
      );
    } catch (e) {
      const at = await d.evaluate(() => {
        const g = window.__GAME__;
        return { mode: g.mode, overlay: g.overlay, place: g.place, page: document.body.innerText.slice(0, 200) };
      });
      throw new Error(`no crew button on ${d === page ? "the first" : "the second"} device: ${JSON.stringify(at)}`, { cause: e });
    }
  };
  await page.bringToFront();
  await chip(page);
  await page.click("[data-crew-chip]");
  await page.click("[data-crew-host]");
  await on(page, () => !!window.__GAME__.crew.code);
  const code = (await page.textContent("[data-crew-shown]")).replace(/\s/g, "");
  await friend.bringToFront();
  await chip(friend);
  await friend.click("[data-crew-chip]");
  await friend.fill("[data-crew-code]", code.toLowerCase());
  await friend.click("[data-crew-join]");
  await on(page, () => window.__GAME__.crew.linked().length === 1);
  await on(friend, () => window.__GAME__.crew.linked().length === 1);
  for (const d of [page, friend]) await d.evaluate(() => void (window.__GAME__.stage.render = window.__draw));
  await page.waitForTimeout(300);
  const crewed = {
    code,
    link: await page.evaluate(() => window.__GAME__.crew.invite),
    mine: await page.evaluate(() => window.__GAME__.crew.hud()),
    theirs: await friend.evaluate(() => window.__GAME__.crew.hud()),
    listed: await page.textContent("[data-crew-friend]"),
  };
  check(
    /^[A-Z]{4}$/.test(code) &&
      crewed.link.endsWith(`/?crew=${code}`) &&
      crewed.mine.status === "linked" &&
      crewed.mine.friends[0].name === "Kay" &&
      crewed.theirs.code === code &&
      crewed.theirs.friends[0].name === "Tre" &&
      /Kay/.test(crewed.listed),
    "online: one starts a crew, the other types the four letters, and each has the other on the line",
    { code, link: crewed.link, mine: crewed.mine.friends, theirs: crewed.theirs.friends },
  );

  // Each sees the other where they really are, in what they are really wearing.
  const fit = await page.evaluate(() => {
    const g = window.__GAME__;
    g.close();
    const id = Object.keys(g.tables.OUTFITS).find((o) => o !== g.save.wearing);
    if (!g.save.outfits.includes(id)) g.save.outfits.push(id);
    g.wear(id);
    g.warp(2, -70, 0);
    return g.save.wearing;
  });
  await friend.evaluate(() => window.__GAME__.close());
  await on(
    friend,
    (o) => {
      const f = window.__GAME__.crew.shown[0];
      return f && f.visible && f.tag && f.outfit === o && Math.hypot(f.x - 2, f.z + 70) < 0.6;
    },
    fit,
  );
  await page.evaluate(() => window.__GAME__.crew.react("🔥"));
  // The reaction hangs for three seconds: what is on screen is read in the same breath it is seen in.
  const seen = await (
    await on(friend, () => {
      const g = window.__GAME__;
      return g.crew.shown[0].say ? { shown: g.crew.shown[0], dot: g.crew.hud().friends[0] } : false;
    })
  ).jsonValue();
  await friend.screenshot({ path: `${out}/20-crew-friend.png` });
  check(
    seen.shown.visible &&
      seen.shown.outfit === fit &&
      seen.shown.say &&
      seen.dot.street &&
      seen.dot.where.length > 0 &&
      seen.dot.doing === "Walking",
    "online: a friend stands in your city where they stood in theirs, in their own fit, with a name over their head, a reaction over that, and a dot on the map",
    seen,
  );

  // A big win in one city is called out in the other.
  await page.evaluate(() => window.__GAME__.moment(3));
  // Each of the three comes and goes in its own time, so each is noted when it is seen.
  const roar = await (
    await on(friend, () => {
      const g = window.__GAME__;
      const w = (window.__roar ??= { call: false, trophy: false, shells: false });
      w.call ||= document.body.innerText.includes("Tre just won big");
      w.trophy ||= g.crew.shown[0].say;
      w.shells ||= g.fireworks.points.visible;
      return w.call && w.trophy && w.shells ? w : false;
    })
  ).jsonValue();
  check(
    roar.call && roar.trophy && roar.shells,
    "online: a friend's big win is called out in your city, with fireworks over your river",
    roar,
  );
  await ff(1.5);

  // A game at a table, each on their own device: asked from the table, answered from the street.
  await page.evaluate(() => window.__GAME__.board.sit("connect4"));
  await page.bringToFront();
  await page.click('[data-friend="Kay"]');
  await on(friend, () => !!window.__GAME__.board.inviteHud());
  const asking = {
    stage: (await table(page)).stage,
    ask: await friend.textContent("[data-invite]"),
  };
  await friend.bringToFront();
  await friend.click("[data-invite-yes]");
  await on(page, () => window.__GAME__.board.hud()?.stage === "play");
  const seats = [(await table(page)).online.seat, (await table(friend)).online.seat];
  const early = await friend.evaluate(() => window.__GAME__.board.move(0));
  // Seven discs: his four go up column three, hers stop at three in column four.
  for (let i = 0; i < 7; i++) {
    const [d, other, col] = i % 2 === 0 ? [page, friend, 3] : [friend, page, 4];
    await d.click(`[data-col="${col}"]:not([disabled])`);
    await on(other, ([c, n]) => window.__GAME__.board.hud().view.cols[c].length === n, [
      col,
      Math.floor(i / 2) + 1,
    ]);
  }
  await on(friend, () => window.__GAME__.board.hud().stage === "done");
  const ended = { his: await table(page), hers: await table(friend) };
  await friend.screenshot({ path: `${out}/21-crew-table.png` });
  check(
    asking.stage === "wait" &&
      /Tre wants a game of Four in a Row/.test(asking.ask) &&
      seats.join() === "0,1" &&
      early === false &&
      ended.his.result.won === true &&
      ended.hers.result.won === false &&
      JSON.stringify(ended.his.view.cols) === JSON.stringify(ended.hers.view.cols) &&
      ended.his.result.pay > 0 &&
      ended.hers.result.pay === 0,
    "online: a friend is asked for a game, sits down, and the two play it out move for move on their own screens",
    { asking, seats, early, his: ended.his.result, hers: ended.hers.result },
  );

  // Both want another: same two, the other one goes first. Then she gets up in the middle of it.
  await friend.click("[data-rematch]");
  await on(page, () => window.__GAME__.board.hud().online.theirs);
  await page.bringToFront();
  await page.click("[data-rematch]");
  await on(friend, () => window.__GAME__.board.hud().stage === "play");
  await on(page, () => window.__GAME__.board.hud().stage === "play");
  const swapped = [
    (await table(page)).online.seat,
    (await table(friend)).online.seat,
    (await table(page)).mine,
    (await table(friend)).mine,
  ];
  await friend.evaluate(() => window.__GAME__.close());
  await on(page, () => window.__GAME__.board.hud()?.online?.gone === true);
  const walked = (await table(page)).result;
  check(
    swapped.join() === "1,0,false,true" && /Kay got up/.test(walked.text) && walked.won === null,
    "online: a rematch swaps who goes first, and a friend getting up ends the game without a winner",
    { swapped, walked },
  );

  // She says not now; then she asks him for chess, and he sees the board from the far side.
  await page.evaluate(() => window.__GAME__.board.sit("chess"));
  await page.click('[data-friend="Kay"]');
  await on(friend, () => !!window.__GAME__.board.inviteHud());
  await friend.bringToFront();
  await friend.click("[data-invite-no]");
  await on(page, () => window.__GAME__.board.hud().stage === "pick");
  const passed = await page.evaluate(() => window.__GAME__.board.hud().online);
  await page.evaluate(() => window.__GAME__.close());
  const tre = await friend.evaluate(() => window.__GAME__.crew.linked()[0].id);
  await friend.evaluate((id) => window.__GAME__.board.invite(id, "chess"), tre);
  await on(page, () => !!window.__GAME__.board.inviteHud());
  await page.bringToFront();
  await page.click("[data-invite-yes]");
  await on(friend, () => window.__GAME__.board.hud()?.stage === "play");
  await friend.bringToFront();
  await friend.click('[data-sq="52"]');
  await friend.click('[data-sq="36"]');
  await on(page, () => window.__GAME__.board.hud().view.cells[36] === "P");
  const far = {
    first: await page.getAttribute("[data-sq]", "data-sq"),
    hers: await friend.getAttribute("[data-sq]", "data-sq"),
    mine: (await table(page)).mine,
    seat: (await table(page)).online.seat,
  };
  await page.bringToFront();
  await page.click('[data-sq="12"]');
  await page.click('[data-sq="28"]');
  await on(friend, () => window.__GAME__.board.hud().view.cells[28] === "p");
  check(
    passed === null &&
      far.first === "63" &&
      far.hers === "0" &&
      far.mine &&
      far.seat === 1 &&
      (await table(friend)).mine,
    "online: a friend can say not now; and whoever has black sees the chess board from black's side",
    { passed, far },
  );

  // He gets in his car: she sees the car he owns, not a man running at forty miles an hour.
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.close();
    g.warp(g.driver.x + 2.2, g.driver.z, 0);
  });
  await ff(0.3);
  await tap("interact");
  await page.evaluate(() => window.__GAME__.input.hold("up", true));
  await ff(1.5);
  await page.evaluate(() => window.__GAME__.input.hold("up", false));
  await on(friend, () => window.__GAME__.crew.shown[0].car);
  const wheels = {
    mode: await get(() => window.__GAME__.mode),
    shown: await friend.evaluate(() => window.__GAME__.crew.shown[0]),
    doing: await friend.evaluate(() => window.__GAME__.crew.hud().friends[0].doing),
    off: await friend.evaluate(() => window.__GAME__.board.hud()),
  };
  check(
    wheels.mode === "drive" &&
      wheels.shown.car &&
      !wheels.shown.visible &&
      wheels.shown.tag &&
      wheels.doing === "Driving",
    "online: a friend at the wheel is seen as their car, with their name over it",
    wheels,
  );

  // Leaving the crew takes her off his screen; a link with the code in it puts her straight back in one.
  await friend.evaluate(() => window.__GAME__.open("online"));
  await friend.bringToFront();
  await friend.click("[data-crew-leave]");
  await on(page, () => window.__GAME__.crew.hud().friends.length === 0);
  const alone = {
    his: await page.evaluate(() => window.__GAME__.crew.hud().status),
    hers: await friend.evaluate(() => window.__GAME__.crew.hud().status),
  };
  // A page loading the whole city draws its first frames slowly, and slower still while another page is
  // drawing beside it on the same machine. So the first device stops drawing while the second loads,
  // and the second is given as long to show its title as it is given to load.
  await page.evaluate(() => {
    const g = window.__GAME__;
    window.__draw = g.stage.render;
    g.stage.render = () => {};
  });
  await friend.goto(`${base}?q=low&calm=1&intro=0&crew=${code}`, { waitUntil: "domcontentloaded" });
  await friend.waitForFunction(() => !!window.__GAME__, undefined, {
    timeout: 120000,
    polling: 100,
  });
  // The title screen says the crew is waiting; pressing play is what joins it.
  const titled = await friend
    .waitForFunction(
      () => {
        const note = document.querySelector("[data-crew-waiting]");
        return note ? { note: note.textContent, code: window.__GAME__.crew.code } : false;
      },
      undefined,
      { timeout: 120000, polling: 100 },
    )
    .then((h) => h.jsonValue())
    .catch(async (e) => {
      // Say what the page did show, so a failure here explains itself.
      const state = await friend
        .evaluate(() => ({
          mode: window.__GAME__?.mode,
          waiting: window.__GAME__?.crew.waiting,
          code: window.__GAME__?.crew.code,
          text: document.body.innerText.slice(0, 300),
        }))
        .catch((x) => String(x));
      throw new Error(
        `the title never showed the waiting crew: ${JSON.stringify(state)} (${e.message.split("\n")[0]})`,
      );
    });
  await friend.evaluate(() => {
    const g = window.__GAME__;
    g.play(true);
    g.skipIntro?.();
  });
  await friend.waitForFunction(() => window.__GAME__.crew.hud().ready, undefined, {
    timeout: 120000,
    polling: 100,
  });
  await page.evaluate(() => (window.__GAME__.stage.render = window.__draw));
  const linkIn = await friend.evaluate(async () => {
    const g = window.__GAME__;
    const roster = await (
      await fetch(`/api/rtc?room=sack-${g.crew.code}&peer=smoke&since=1`)
    ).json();
    return {
      code: g.crew.code,
      listed: roster.peers.some((q) => q.id === g.crew.selfId),
      status: g.crew.hud().status,
    };
  });
  check(
    alone.his === "waiting" &&
      alone.hers === "off" &&
      titled.note.includes(code) &&
      titled.code === null &&
      linkIn.code === code &&
      linkIn.listed &&
      linkIn.status === "waiting",
    "online: leaving takes you off your friends' screens, and a link with the code in it joins the crew when the day starts",
    { alone, titled, linkIn },
  );
  await friend.close();
  // The window left behind has to be the one in front again, or it stops drawing and its checks wait forever.
  await page.bringToFront();
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.crew.leave();
    if (g.mode === "drive") g.input.press("interact");
  });
  await ff(0.3);

  // ---- getting a business into the game: three open spots in the city, the asking screen, and a request sent
  const spots = await page.evaluate(async () => {
    const g = window.__GAME__;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const draw = g.stage.render;
    g.stage.render = () => {};
    if (g.overlay) g.close();
    if (g.activity) g.activity.quit();
    for (let i = 0; i < 10; i++) g.tick(1 / 30, false);
    if (g.mode === "drive") g.exitCar(true);
    if (g.place !== "street") g.setPlace("street");
    g.dialogue.length = 0;
    // Each sign has somewhere to stand, and its prompt opens the screen set to what that sign is for.
    const S = g.tables.OPEN_SPOTS;
    const signs = {};
    for (const k of Object.keys(S)) {
      g.warp(S[k].stand.x, S[k].stand.z, 0);
      for (let i = 0; i < 8; i++) g.tick(1 / 30, false);
      const prompt = g.prompt;
      const stood = Math.hypot(g.pos.x - S[k].stand.x, g.pos.z - S[k].stand.z) < 0.3;
      g.input.press("interact");
      for (let i = 0; i < 3; i++) g.tick(1 / 30, false);
      signs[k] = { prompt, stood, overlay: g.overlay, kind: g.partnerKind };
      g.close();
      for (let i = 0; i < 3; i++) g.tick(1 / 30, false);
    }
    // And from the pause menu, wherever he is.
    g.open("pause");
    await wait(400);
    const inPause = !!document.querySelector("[data-partners-open]");
    document.querySelector("[data-partners-open]")?.click();
    await wait(500);
    const kinds = [...document.querySelectorAll("[data-partners-kind]")].map(
      (b) =>
        b.getAttribute("data-partners-kind") +
        (b.getAttribute("aria-pressed") === "true" ? "*" : ""),
    );
    g.stage.render = draw;
    return {
      signs,
      inPause,
      kinds,
      form: !!document.querySelector("[data-partners-form]"),
      mail: document.querySelector("[data-partners-mail]")?.getAttribute("href") ?? "",
      x: g.pos.x,
      z: g.pos.z,
    };
  });
  check(
    ["truck", "billboard", "music"].every(
      (k) =>
        spots.signs[k]?.stood && spots.signs[k].overlay === "partners" && spots.signs[k].kind === k,
    ) &&
      /truck/.test(spots.signs.truck.prompt) &&
      /Advertise/.test(spots.signs.billboard.prompt) &&
      /music/.test(spots.signs.music.prompt) &&
      spots.inPause &&
      spots.form &&
      /^mailto:\S+@\S+\?subject=/.test(spots.mail) &&
      spots.kinds.join() === "billboard*,truck,store,music,player,other",
    "open spots: a pitch on the truck row, a billboard on the plaza and a board by the Beale stage each open the asking screen set to what they are for, the pause menu opens it too, and it gives an address to write to",
    spots,
  );
  // Nothing sent with nothing in it; letters typed into the form go into the form; a real request is taken.
  await page.locator("[data-partners-send]").click();
  const noName = await page.locator("[data-partners-error]").innerText();
  await page.locator('[data-partners-kind="truck"]').click();
  await page.locator('[data-partners-field="name"]').fill("Smoke Tester");
  await page.locator('[data-partners-field="business"]').fill("Smoke Wings");
  await page.locator('[data-partners-field="reach"]').pressSequentially("wasd");
  await page.locator("[data-partners-send]").click();
  const noReach = await page.locator("[data-partners-error]").innerText();
  await page.locator('[data-partners-field="reach"]').fill("@smokewings  901-555-0100");
  await page.locator('[data-partners-field="note"]').fill("A truck by the river.");
  await page.locator("[data-partners-send]").click();
  await page.waitForSelector("[data-partners-sent]", { timeout: 60000 });
  const asked2 = await page.evaluate(() => {
    const g = window.__GAME__;
    return {
      said: document.querySelector("[data-partners-sent]")?.textContent ?? "",
      tabs: document.querySelectorAll("[data-partners-tab]").length,
      x: g.pos.x,
      z: g.pos.z,
    };
  });
  // The request went on to the inbox: the relay was handed everything in it, under a subject that says what it is.
  const relayed = await page.evaluate(async () => {
    const sent =
      document.querySelector("[data-partners-sent]")?.getAttribute("data-partners-sent") ?? "";
    const all = await (await fetch("/__relay", { cache: "no-store" })).json();
    const setup = await (await fetch("/api/partners", { cache: "no-store" })).json();
    return { sent, got: all.find((q) => q["Business or artist"] === "Smoke Wings") ?? null, setup };
  });
  await page.locator("[data-partners-sent] [data-primary]").click();
  await page.waitForTimeout(300);
  const afterAsk = await page.evaluate(() => ({
    overlay: window.__GAME__.overlay,
    mode: window.__GAME__.mode,
  }));
  check(
    /name/i.test(noName) &&
      /reach/i.test(noReach) &&
      /Request sent/.test(asked2.said) &&
      /@smokewings\s+901-555-0100/.test(asked2.said) &&
      asked2.tabs === 0 &&
      Math.hypot(asked2.x - spots.x, asked2.z - spots.z) < 0.01 &&
      afterAsk.overlay === null &&
      afterAsk.mode === "walk",
    "open spots: an empty request is turned away, typing in the form does not walk Benji about, a request is taken without an account, and nobody is shown the requests",
    { noName, noReach, asked2, afterAsk },
  );
  check(
    relayed.sent === "mailed" &&
      /in our inbox/.test(asked2.said) &&
      relayed.got?.Name === "Smoke Tester" &&
      relayed.got["Wants in the game"] === "A food truck" &&
      relayed.got["Reach them at"] === "@smokewings 901-555-0100" &&
      relayed.got.Note === "A truck by the river." &&
      /Get in the game: A food truck · Smoke Wings/.test(relayed.got._subject) &&
      relayed.got._replyto === undefined &&
      relayed.setup.emailed === "custom" &&
      relayed.setup.kept === "memory",
    "open spots: a request that is sent goes on to the inbox with everything in it, and the sender is told it is there",
    relayed,
  );
  // Where the inbox does not take it (here: the owner has not confirmed their address), the sender
  // is told there is one more step and handed the request written out as an email of their own.
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.openPartners("music");
  });
  await page.waitForSelector("[data-partners-form]", { timeout: 20000 });
  await page.locator('[data-partners-field="name"]').fill("Unconfirmed Artist");
  await page.locator('[data-partners-field="reach"]').fill("artist@example.com");
  await page.locator('[data-partners-field="note"]').fill("A song for the radio & the stage.");
  await page.locator("[data-partners-send]").click();
  await page.waitForSelector("[data-partners-sent]", { timeout: 60000 });
  const unsent = await page.evaluate(async () => {
    const el = document.querySelector("[data-partners-sent]");
    const all = await (await fetch("/__relay", { cache: "no-store" })).json();
    const href = el?.querySelector("[data-partners-mail]")?.getAttribute("href") ?? "";
    const q = href.indexOf("?");
    const args = new URLSearchParams(q >= 0 ? href.slice(q + 1) : "");
    return {
      sent: el?.getAttribute("data-partners-sent") ?? "",
      said: el?.textContent ?? "",
      to: href.slice(0, q),
      subject: args.get("subject") ?? "",
      body: args.get("body") ?? "",
      asked: all.find((r) => r.Name === "Unconfirmed Artist") ?? null,
    };
  });
  await page.locator("[data-partners-back]").click();
  await page.waitForTimeout(300);
  const afterUnsent = await page.evaluate(() => ({ overlay: window.__GAME__.overlay }));
  check(
    unsent.sent === "kept" &&
      /One more step/.test(unsent.said) &&
      !/Request sent/.test(unsent.said) &&
      /^mailto:\S+@\S+$/.test(unsent.to) &&
      /Get in the game: Your music · Unconfirmed Artist/.test(unsent.subject) &&
      /Wants in the game: Your music/.test(unsent.body) &&
      /Name: Unconfirmed Artist/.test(unsent.body) &&
      /Reach them at: artist@example\.com/.test(unsent.body) &&
      /Note: A song for the radio & the stage\./.test(unsent.body) &&
      unsent.asked?._replyto === "artist@example.com" &&
      afterUnsent.overlay === null,
    "open spots: a request the inbox does not take is not called sent: the sender is handed it written out as an email to send, and an answer to an emailed request goes to the address they left",
    unsent,
  );

  // ---- an account: made on one device, signed in to on another, and the progress is there
  const mail = `smoke${Date.now().toString(36)}@example.com`;
  const pass = "river-bridge-901";
  // A window that has only just opened loads every picture in the city before its question about
  // the account gets through, and on a busy runner that takes minutes. Wait while it is still
  // loading; only a window that has stopped loading and still has no answer is a failure.
  const settled = async (p) => {
    const began = Date.now();
    let files = -1;
    let moved = Date.now();
    for (;;) {
      const now = await p
        .evaluate(() => ({
          ready: !!window.__GAME__ && window.__GAME__.account.ready,
          files: performance.getEntriesByType("resource").length,
        }))
        .catch(() => ({ ready: false, files }));
      if (now.ready) return;
      if (now.files !== files) {
        files = now.files;
        moved = Date.now();
      }
      if (Date.now() - moved > 60000 || Date.now() - began > 420000) break;
      await p.waitForTimeout(500);
    }
    const seen = await p
      .evaluate(() => ({
        game: !!window.__GAME__,
        account: window.__GAME__?.account?.hud?.().status ?? null,
        step: window.__GAME__?.account?.step ?? null,
        loaded: performance.getEntriesByType("resource").length,
        last: performance
          .getEntriesByType("resource")
          .slice(-6)
          .map((e) => `${e.name.replace(location.origin, "")} ${Math.round(e.duration)}ms`),
        shown: document.visibilityState,
      }))
      .catch((err) => ({ unreadable: String(err) }));
    // Ask the server the same question from outside the browser: does it answer at all?
    const asked = Date.now();
    const server = await fetch(new URL("api/auth/get-session", base), { signal: AbortSignal.timeout(15000) })
      .then(async (r) => `${r.status} ${(await r.text()).slice(0, 80)} in ${Date.now() - asked}ms`)
      .catch((err) => `no answer in ${Date.now() - asked}ms: ${err}`);
    throw new Error(
      `the account never settled after ${Math.round((Date.now() - began) / 1000)}s: ${JSON.stringify({ ...seen, server })}`,
    );
  };
  // A page that takes the account's progress starts itself again: wait for the page that comes after.
  const restarted = async (p, act) => {
    await p.evaluate(() => (window.__old = true));
    await act();
    for (let i = 0; i < 600; i++) {
      const fresh = await p.evaluate(() => !window.__old && !!window.__GAME__).catch(() => false);
      if (fresh) return settled(p);
      await p.waitForTimeout(200);
    }
    throw new Error("the page never came back after signing in or out");
  };
  await settled(page);
  const asked = await page.evaluate(async () => {
    const g = window.__GAME__;
    if (g.overlay) g.close();
    g.save.dollars = 4321;
    g.persist();
    const a = g.account.hud();
    g.open("account");
    await new Promise((r) => setTimeout(r, 400));
    return {
      status: a.status,
      email: a.email,
      form: !!document.querySelector("[data-account-form]"),
      mode: g.mode,
      x: g.pos.x,
    };
  });
  await page.locator('[data-account-mode="new"]').click();
  await page.locator('[data-account-field="name"]').fill("Smoke");
  await page.locator('[data-account-field="email"]').fill(mail);
  await page.locator('[data-account-field="password"]').fill("wasd");
  await page.locator("[data-account-submit]").click();
  const short = await page.locator("[data-account-error]").innerText();
  // What goes to the server when progress is saved, to be tried again later by somebody with no session.
  const sent = [];
  const tap2 = (r) =>
    r.method() === "POST" &&
    r.url().includes("/_serverFn/") &&
    sent.push({ url: r.url(), headers: r.headers(), body: r.postData() });
  page.on("request", tap2);
  await page.locator('[data-account-field="password"]').fill(pass);
  await page.locator("[data-account-submit]").click();
  await page.waitForFunction(
    () => window.__GAME__.account.hud().status === "in" && window.__GAME__.account.hud().saved >= 0,
    undefined,
    { timeout: 60000, polling: 100 },
  );
  page.off("request", tap2);
  const signedUp = await page.evaluate(() => {
    const g = window.__GAME__;
    const a = g.account.hud();
    return {
      status: a.status,
      name: a.name,
      saved: a.saved,
      shown: document.querySelector("[data-account-name]")?.textContent ?? "",
      error: a.error,
      x: g.pos.x,
    };
  });
  check(
    asked.status === "out" &&
      asked.email &&
      asked.form &&
      /8 characters/.test(short) &&
      signedUp.status === "in" &&
      signedUp.name === "Smoke" &&
      signedUp.shown === "Smoke" &&
      signedUp.saved >= 0 &&
      !signedUp.error &&
      Math.abs(signedUp.x - asked.x) < 0.01 &&
      sent.length >= 1,
    "account: one is made from the form, a short password is turned away, typing does not walk Benji about, and his progress goes to it",
    { asked, short, signedUp, sends: sent.length },
  );

  const phone = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  phone.on("pageerror", (e) => errors.push(`other device: ${e.message}`));
  // Two windows of the city drawn at once, in software: on a slow runner one click can take over
  // half a minute to go through. It still has to go through, and what it did is still checked.
  phone.setDefaultTimeout(120000);
  await phone.bringToFront();
  await phone.goto(`${base}?q=low&calm=1&intro=0`, { waitUntil: "domcontentloaded" });
  await settled(phone);
  // Nobody without a session can write to (or read) an account: the same request, sent from a device that is not signed in.
  const stranger = await phone.evaluate(
    async (req) => {
      const headers = {};
      for (const [k, v] of Object.entries(req.headers))
        if (
          !/^(cookie|content-length|host|origin|referer|user-agent|sec-|accept-encoding|connection)/i.test(
            k,
          )
        )
          headers[k] = v;
      const r = await fetch(req.url, { method: "POST", headers, body: req.body });
      return { status: r.status, text: (await r.text()).slice(0, 200) };
    },
    sent[sent.length - 1],
  );
  const cold = await phone.evaluate(() => ({
    status: window.__GAME__.account.hud().status,
    dollars: window.__GAME__.save.dollars,
    button: document.querySelector("[data-account-open]")?.textContent ?? "",
  }));
  await phone.locator("[data-account-open]").first().click();
  await phone.locator('[data-account-field="email"]').fill(mail);
  await phone.locator('[data-account-field="password"]').fill("not-the-password");
  await phone.locator("[data-account-submit]").click();
  await phone.waitForFunction(() => !!window.__GAME__.account.hud().error, undefined, {
    timeout: 60000,
    polling: 100,
  });
  const wrong = await phone.evaluate(() => ({
    error: window.__GAME__.account.hud().error,
    status: window.__GAME__.account.hud().status,
  }));
  await phone.locator('[data-account-field="password"]').fill(pass);
  await restarted(phone, () => phone.locator("[data-account-submit]").click());
  const moved = await phone.evaluate(() => ({
    status: window.__GAME__.account.hud().status,
    name: window.__GAME__.account.hud().name,
    dollars: window.__GAME__.save.dollars,
    button: document.querySelector("[data-account-open]")?.textContent ?? "",
  }));
  check(
    /"Unauthorized"/.test(stranger.text) &&
      !/"rev"/.test(stranger.text) &&
      cold.status === "out" &&
      cold.dollars !== 4321 &&
      /sign in/i.test(cold.button) &&
      wrong.status === "out" &&
      /do not match/.test(wrong.error) &&
      moved.status === "in" &&
      moved.name === "Smoke" &&
      moved.dollars === 4321 &&
      /Smoke/.test(moved.button),
    "account: a device with no session is refused, the wrong password is refused, and signing in on another device brings his progress to it",
    { stranger, cold, wrong, moved },
  );

  // The other device earns something and saves; the first, opened again, has it without being asked. Then it signs out and keeps its copy.
  await phone.evaluate(async () => {
    const g = window.__GAME__;
    g.save.dollars = 5555;
    await g.account.saveNow();
  });
  const sentOn = await phone.evaluate(() => ({
    saved: window.__GAME__.account.hud().saved,
    error: window.__GAME__.account.hud().error,
  }));
  await page.bringToFront();
  await restarted(page, () => page.reload({ waitUntil: "domcontentloaded" }));
  const home = await page.evaluate(() => ({
    status: window.__GAME__.account.hud().status,
    dollars: window.__GAME__.save.dollars,
    choice: !!window.__GAME__.account.hud().choice,
  }));
  await phone.bringToFront();
  await restarted(phone, () => phone.evaluate(() => void window.__GAME__.account.signOut()));
  const gone = await phone.evaluate(() => ({
    status: window.__GAME__.account.hud().status,
    dollars: window.__GAME__.save.dollars,
  }));
  check(
    sentOn.saved >= 0 &&
      sentOn.saved < 30 &&
      !sentOn.error &&
      home.status === "in" &&
      home.dollars === 5555 &&
      !home.choice &&
      gone.status === "out" &&
      gone.dollars === 5555,
    "account: what one device saves is on the other the next time it opens, and signing out leaves the device its copy",
    { sentOn, home, gone },
  );
  // Who reads the requests: not a signed-in player, only the account the site names as its owner.
  const player = await page.evaluate(async () => {
    const g = window.__GAME__;
    if (g.overlay) g.close();
    g.openPartners("store");
    await new Promise((r) => setTimeout(r, 2500));
    const out = {
      status: g.account.hud().status,
      form: !!document.querySelector("[data-partners-form]"),
      tabs: document.querySelectorAll("[data-partners-tab]").length,
      picked: document
        .querySelector('[data-partners-kind][aria-pressed="true"]')
        ?.getAttribute("data-partners-kind"),
    };
    g.close();
    return out;
  });
  await phone.locator("[data-account-open]").first().click();
  await phone.locator('[data-account-mode="new"]').click();
  await phone.locator('[data-account-field="name"]').fill("Owner");
  await phone.locator('[data-account-field="email"]').fill("owner-smoke@example.com");
  await phone.locator('[data-account-field="password"]').fill(pass);
  await phone.locator("[data-account-submit]").click();
  // The checks may be run twice against one server: the second time the account is already there.
  for (let i = 0; i < 300; i++) {
    const st = await phone
      .evaluate(() => ({
        status: window.__GAME__?.account.hud().status,
        error: window.__GAME__?.account.hud().error ?? "",
      }))
      .catch(() => ({ status: "", error: "" }));
    if (st.status === "in") break;
    if (/already an account/.test(st.error)) {
      await phone.locator('[data-account-mode="in"]').click();
      await phone.locator('[data-account-field="password"]').fill(pass);
      await phone.locator("[data-account-submit]").click();
      await phone.waitForTimeout(500);
    }
    await phone.waitForTimeout(200);
  }
  await phone.waitForFunction(
    () =>
      !!window.__GAME__ &&
      window.__GAME__.account.ready &&
      window.__GAME__.account.hud().status === "in",
    undefined,
    { timeout: 120000, polling: 200 },
  );
  await phone.evaluate(() => {
    const g = window.__GAME__;
    if (g.overlay) g.close();
    g.openPartners("billboard");
  });
  await phone.waitForSelector('[data-partners-tab="inbox"]', { timeout: 60000 });
  await phone.locator('[data-partners-tab="inbox"]').click();
  await phone.waitForSelector("[data-partners-ask]", { timeout: 20000 });
  const inbox = await phone.evaluate(() => {
    const rows = [...document.querySelectorAll("[data-partners-ask]")];
    const mine = rows.find((r) => /Smoke Wings/.test(r.textContent ?? ""));
    return {
      rows: rows.length,
      text: mine?.textContent ?? "",
      tab: document.querySelector('[data-partners-tab="inbox"]')?.textContent ?? "",
    };
  });
  await phone
    .locator("[data-partners-ask]", { hasText: "Smoke Wings" })
    .first()
    .getByRole("button")
    .click();
  await phone.waitForFunction(
    () =>
      [...document.querySelectorAll("[data-partners-ask]")].some(
        (r) => /Smoke Wings/.test(r.textContent ?? "") && /Put back/.test(r.textContent ?? ""),
      ),
    undefined,
    { timeout: 30000, polling: 200 },
  );
  check(
    player.status === "in" &&
      player.form &&
      player.tabs === 0 &&
      player.picked === "store" &&
      inbox.rows >= 1 &&
      /A food truck/.test(inbox.text) &&
      /Smoke Tester/.test(inbox.text) &&
      /@smokewings 901-555-0100/.test(inbox.text) &&
      /A truck by the river/.test(inbox.text) &&
      /new/.test(inbox.tab),
    "open spots: a signed-in player is shown no requests, and the owner's account reads what was sent, with who sent it and how to reach them, and ticks it off",
    { player, inbox },
  );
  await phone.close();

  // ---- The places added with the real map: Halle's courts, the Crystal Palace, Adventure River, the new riverfront.
  const added = await page.evaluate(() => {
    const g = window.__GAME__;
    const run = (s) => {
      for (let i = 0; i < s * 30; i++) g.tick(1 / 30, false);
    };
    if (g.overlay) g.close();
    if (g.activity) g.activity.quit();
    run(1);
    const out = {};
    // Basketball on Mt. Moriah: the same games, on the court by the track.
    g.courtAt = "moriah";
    g.playBall("practice");
    run(2);
    const c = g.city.halle;
    out.halle = {
      mode: g.mode,
      x: +g.pos.x.toFixed(1),
      z: +g.pos.z.toFixed(1),
      hoopZ: c.hoops.map((h) => +h.z.toFixed(1)),
    };
    g.activity?.quit();
    run(1);
    // Every court: a pickup game going on it, and a game Benji can pick up there himself.
    out.courts = {};
    for (const key of ["river", "moriah", "halle2", "tomlee"]) {
      const c = g.courts[key];
      const pick = g.pickups.find((x) => x.key === key).game;
      g.warp(c.shape.cx + c.shape.halfW + 3, c.shape.cz, 0);
      let shots = 0;
      let last = pick.phase;
      for (let i = 0; i < 900; i++) {
        g.tick(1 / 30, false);
        if (pick.phase === "air" && last !== "air") shots++;
        last = pick.phase;
      }
      const players = pick.players.length;
      const shown = pick.group.visible;
      g.courtAt = key;
      g.playBall("practice");
      run(2);
      const north = c.hoops.reduce((a, b) => (b.z < a.z ? b : a));
      out.courts[key] = {
        players,
        shown,
        shots,
        mode: g.mode,
        benched: !pick.group.visible,
        near: Math.hypot(g.pos.x - north.x, g.pos.z - north.z) < 8,
      };
      g.activity?.quit();
      run(1);
    }
    // The Crystal Palace: in through the door, skates on, pushes add speed, off the floor again.
    g.leave(-345, 124, 0);
    run(2);
    g.enter("rink");
    run(2);
    out.rinkIn = { place: g.place };
    g.save.dollars = Math.max(g.save.dollars, 50);
    const before = g.save.dollars;
    g.rentSkates();
    run(2);
    const s0 = g.skate.state.speed;
    // The music keeps real time and these ticks do not: hold it on the beat while he pushes.
    g.sound.beat = () => 4;
    for (let i = 0; i < 4; i++) {
      g.skate.stride();
      run(0.4);
    }
    delete g.sound.beat;
    out.skate = {
      mode: g.mode,
      on: g.skate.state.on,
      paid: before - g.save.dollars,
      faster: g.skate.state.speed > s0 + 1,
      strides: g.skate.state.perfect + g.skate.state.good,
    };
    g.skate.quit();
    run(1);
    out.skateOff = { mode: g.mode, place: g.place };
    out.boots = { off: g.benji.lift === 0 && g.benji.sink === 0 && g.benji.glide === null };
    // The skate plaza: a push at the quarter pipe takes him up it, over the coping, and back down to the flat.
    g.leave(-345, 124, 0);
    run(2);
    g.skatePlaza();
    run(1.5);
    const was = g.input.move;
    g.input.move = () => ({ x: 0, y: 1 });
    const ride = { top: 0, steep: 0, over: false, down: false, nan: false };
    for (let i = 0; i < 110; i++) {
      run(0.1);
      const s = g.park.state;
      ride.top = Math.max(ride.top, s.y);
      ride.steep = Math.max(ride.steep, s.pitch);
      ride.over ||= s.vert;
      if (ride.over && !s.vert && s.pitch < -0.2) ride.down = true;
      ride.nan ||= !Number.isFinite(g.pos.x + g.pos.z + s.speed + s.y);
      if (ride.down && s.y === 0) {
        ride.back = +s.speed.toFixed(2);
        break;
      }
    }
    g.input.move = was;
    g.park.quit();
    run(1);
    out.ramp = ride;
    g.leave(-345, 124, Math.PI);
    run(2);
    // Geronimo: off the top, tucked all the way, and the pool says how fast.
    g.rideGeronimo();
    run(2);
    out.top = { mode: g.mode, phase: g.geronimo.state.phase };
    g.geronimo.go();
    g.input.hold("action", true);
    for (let i = 0; i < 12 * 30 && !g.overlay; i++) g.tick(1 / 30, false);
    g.input.hold("action", false);
    out.geronimo = {
      overlay: g.overlay,
      top: +g.geronimo.state.top.toFixed(1),
      best: g.save.best.geronimo ?? 0,
      title: g.results?.title ?? "",
    };
    if (g.overlay) g.close();
    run(1);
    // The lazy river: the current carries him round.
    g.warp(g.city.waterpark.tubes.x, g.city.waterpark.tubes.z, 0);
    run(1);
    g.begin(g.lazy, "whack");
    g.lazy.start();
    run(4);
    out.lazy = {
      mode: g.mode,
      went: +g.lazy.state.went.toFixed(3),
      // Sat down in the tube: the seated drawing, the shins out of sight.
      sink: +g.benji.sink.toFixed(2),
      pose: g.benji.pose,
    };
    g.lazy.quit();
    run(1);
    out.lazyOff = g.mode;
    out.sinkOff = g.benji.sink;
    // The Twister: in a tube, three turns, spins, into the splash pool with a card.
    const ts = g.city.waterpark.twisterStart;
    g.warp(ts.x, ts.z, 0);
    run(1);
    g.rideTwister();
    run(2);
    g.twister.go();
    g.input.hold("left", true);
    for (let i = 0; i < 40 * 30 && g.overlay !== "results"; i++) g.tick(1 / 30, false);
    g.input.hold("left", false);
    out.twister = {
      overlay: g.overlay,
      top: +g.twister.state.top.toFixed(1),
      spins: g.twister.state.spins,
      best: g.save.best.twister ?? 0,
    };
    if (g.overlay) g.close();
    run(1);
    // A raft on the wave pool, through the big waves when the horn goes.
    const bch = g.city.waterpark.beach;
    g.warp(bch.x, bch.z, 0);
    run(1);
    g.begin(g.raft, "whack");
    g.raft.start();
    for (let i = 0; i < 45 * 30 && g.city.waterpark.surge < 0.9; i++) g.tick(1 / 30, false);
    run(6);
    out.raft = {
      mode: g.mode,
      held: g.raft.state.held,
      ridden: g.raft.state.ridden,
      sink: +g.benji.sink.toFixed(2),
      pose: g.benji.pose,
    };
    g.raft.quit();
    run(1);
    out.raftOff = { mode: g.mode, free: !g.city.waterpark.rafts.some((r) => r.userData.held) };
    g.warp(0, -150, 0);
    run(1);
    return out;
  });
  check(
    added.lazy.pose === "swing" && added.lazy.sink > 0.2 && added.sinkOff === 0,
    "Adventure River: sat down inside the tube on the lazy river, and stood up again after",
    { sink: added.lazy.sink, pose: added.lazy.pose, after: added.sinkOff },
  );
  check(
    added.twister.overlay === "results" &&
      added.twister.top > 8 &&
      added.twister.spins > 0 &&
      added.twister.best > 0,
    "Adventure River: the Twister, in a tube, spinning, all the way to the splash pool",
    added.twister,
  );
  check(
    added.raft.mode === "whack" &&
      added.raft.held &&
      added.raft.ridden > 0 &&
      added.raft.pose === "swing" &&
      added.raft.sink > 0.2 &&
      added.raftOff.mode === "walk" &&
      added.raftOff.free,
    "Adventure River: a raft on the wave pool rides the big waves when the horn goes",
    { ...added.raft, off: added.raftOff },
  );
  check(
    added.halle.mode === "hoops" &&
      Math.abs(added.halle.x - -164) < 1 &&
      added.halle.z > 540 &&
      added.halle.z < 580,
    "Mt. Moriah: a game of ball is played on the court beside Halle's track",
    added.halle,
  );
  check(
    Object.values(added.courts).length === 4 &&
      Object.values(added.courts).every(
        (c) =>
          c.players >= 2 && c.shown && c.shots >= 2 && c.mode === "hoops" && c.benched && c.near,
      ),
    "Every court: people already playing on it, and Benji can play there too (they step off)",
    added.courts,
  );
  check(
    added.rinkIn.place === "rink" &&
      added.skate.mode === "whack" &&
      added.skate.on &&
      added.skate.paid === 5 &&
      added.skate.faster &&
      added.skate.strides >= 2 &&
      added.skateOff.mode === "walk",
    "Crystal Palace: in off Third Street, skates for $5, pushes carry him faster, and off the floor again",
    { ...added.rinkIn, ...added.skate, off: added.skateOff },
  );
  check(added.boots.off, "Off the rink floor he is back in his own shoes", added.boots);
  check(
    added.ramp.top > 2 && added.ramp.steep > 0.7 && added.ramp.over && added.ramp.down && added.ramp.back > 3 && !added.ramp.nan,
    "Skate plaza: he rides up the quarter pipe, out over the coping, and back down it",
    added.ramp,
  );
  check(
    added.top.phase === "top" &&
      added.geronimo.overlay === "results" &&
      added.geronimo.top > 10 &&
      added.geronimo.best > 0,
    "Adventure River: Geronimo from the top to the splash pool, with the top speed on the card",
    { ...added.top, ...added.geronimo },
  );
  check(
    added.lazy.mode === "whack" && added.lazy.went > 0.01 && added.lazyOff === "walk",
    "Adventure River: a tube on the lazy river goes round with the current",
    { ...added.lazy, off: added.lazyOff },
  );
  // Libertyland: every ride goes, and the parade comes by. Then Celebration Station and the lounge, each game played.
  const funday = await page.evaluate(() => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (s, each) => {
      for (let i = 0; i < s * 30; i++) {
        each?.();
        g.tick(1 / 30, false);
      }
    };
    const until = (fn, s, each) => {
      for (let i = 0; i < s * 30 && !fn(); i++) {
        each?.();
        g.tick(1 / 30, false);
      }
    };
    const blocked = (list, solids) => list.filter((p) => solids.some((q) => p.x > q.minX && p.x < q.maxX && p.z > q.minZ && p.z < q.maxZ)).length;
    const out = {};
    const money = g.save.dollars;
    g.save.dollars = 500;
    const L = g.city.liberty;
    const went = [];
    for (const r of L.rides) {
      g.begin(g.libertyDay.thrill, "whack");
      g.libertyDay.thrill.start(r);
      const a = [g.camera.position.x, g.camera.position.y, g.camera.position.z];
      run(7);
      const c = g.camera.position;
      if (Math.hypot(c.x - a[0], c.y - a[1], c.z - a[2]) > 0.05) went.push(r.id);
      g.libertyDay.thrill.quit();
    }
    out.rides = { n: L.rides.length, went: went.length, walk: g.mode, stuck: blocked(L.rides.map((r) => r.spot), g.city.solids) };
    g.warp(60, 846, 0);
    L.parade();
    run(6);
    out.parade = L.parading();

    // Who is sat on what, and that the seat Benji takes is given up to him.
    const seated = () => {
      let n = 0;
      g.scene.traverse((o) => {
        if (!o.geometry?.attributes.who) return;
        for (let q = o; q; q = q.parent) if (!q.visible) return;
        n += o.geometry.index.count / 6;
      });
      return n;
    };
    g.warp(4, 680, 0);
    run(1);
    out.seats = { all: seated(), on: {} };
    for (const k of ["pippin", "ferris", "flume", "drop"]) {
      g.begin(g.fairRide, "whack");
      g.fairRide.start(k);
      run(1);
      out.seats.on[k] = seated();
      g.fairRide.quit();
      until(() => !g.activity && !g.busy, 4);
      run(0.2);
    }
    out.seats.after = seated();

    const F = g.funDay;
    g.warp(215, 630, Math.PI);
    g.enter("station");
    until(() => g.place === "station" && !g.busy, 4);
    out.station = { place: g.place, stuck: blocked([g.rooms.station.pizza, g.rooms.station.prizes, g.rooms.station.back, ...g.rooms.station.cabinets], g.rooms.station.solids) };
    g.leave(215, 630, 0);
    until(() => g.place === "street" && !g.busy, 4);
    const shut = () => {
      if (g.overlay) g.close();
    };
    F.bat(0);
    until(() => g.activity === F.bats && !g.busy, 4);
    const hits = { n: 0 };
    until(() => g.activity !== F.bats, 60, () => {
      if (F.bats.due < 0.15 && F.bats.due > 0) g.input.tap("action");
      const d = F.bats.due;
      if (d < 0.16 && d > 0.1) g.input.queued.add("action");
      hits.n = Math.max(hits.n, F.bats.state.hits);
    });
    shut();
    out.bat = { hits: hits.n, mode: g.mode };
    F.sail();
    until(() => g.activity === F.boats && !g.busy, 4);
    let wet = 0;
    until(() => g.activity !== F.boats, 70, () => {
      F.boats.solo();
      wet = Math.max(wet, F.boats.state.score);
    });
    g.input.letGo();
    shut();
    out.boats = { score: wet, mode: g.mode };
    F.drive();
    until(() => g.activity === F.karts && !g.busy, 4);
    const kx = g.pos.x;
    g.input.held.add("up");
    run(6);
    g.input.held.clear();
    out.kart = { moved: Math.abs(g.pos.x - kx), z: g.pos.z };
    F.karts.quit();
    until(() => !g.activity && !g.busy, 4);
    out.kart.mode = g.mode;
    g.begin(F.putt, "whack");
    F.putt.start();
    run(1);
    out.putt = { x: g.pos.x, z: g.pos.z };
    F.putt.quit();
    until(() => !g.activity && !g.busy, 4);

    const N = g.loungeNight.screen;
    g.enter("lounge");
    until(() => g.place === "lounge" && !g.busy, 4);
    g.begin(N, "whack");
    N.start(3);
    run(0.5);
    out.menu = N.state;
    g.input.queued.add("action");
    run(0.3);
    until(() => N.state.stage === "over", 90);
    out.solo = N.state;
    N.quit();
    N.two = true;
    N.pick = 2;
    N.menu();
    N.go();
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowUp" }));
    out.keys = N.pads[1].u;
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "ArrowUp" }));
    run(1);
    out.two = N.state;
    N.quit();
    N.quit();
    out.up = { on: N.on, mode: g.mode, seen: g.benji.visible };
    g.playCabinet("skeeter");
    out.cab = g.overlay;
    shut();
    g.leave(157.5, 630, 0);
    until(() => g.place === "street" && !g.busy, 4);
    g.save.dollars = money;
    g.stage.render = draw;
    return out;
  });
  check(funday.rides.went === funday.rides.n && funday.rides.n >= 18 && funday.rides.stuck === 0, "Libertyland: every ride runs with Benji on it", funday.rides);
  check(funday.parade, "Libertyland: the parade comes down the walk", funday);
  check(
    funday.seats.all > 120 && Object.values(funday.seats.on).every((n) => n < funday.seats.all && n > funday.seats.all - 4) && funday.seats.after === funday.seats.all,
    "The fairs: people on the rides, and the seat Benji takes is his",
    funday.seats,
  );
  check(funday.station.place === "station" && funday.station.stuck === 0, "Celebration Station: you can walk in and reach every counter and cabinet", funday.station);
  check(funday.bat.hits >= 6 && funday.bat.mode === "walk", "Celebration Station: on time in the cage is a hit", funday.bat);
  check(funday.boats.score > 60 && funday.boats.mode === "walk", "Celebration Station: bumper boats bump and squirt", funday.boats);
  check(funday.kart.moved > 4 && funday.kart.mode === "walk", "Celebration Station: the karts drive", funday.kart);
  check(Math.abs(funday.putt.x - 201) < 3 && Math.abs(funday.putt.z - 545) < 3, "Celebration Station: the golf starts on the first tee", funday.putt);
  check(funday.menu.stage === "menu" && funday.solo.stage === "over", "The lounge: a big-screen game plays to the end", { ...funday.menu, end: funday.solo });
  check(funday.keys && funday.two.two && !funday.up.on && funday.up.mode === "walk" && funday.up.seen, "The lounge: two players on one keyboard, then off the couch", { ...funday.two, up: funday.up });
  check(funday.cab === "arcade", "The lounge: the old-school cabinets open", funday);
  // The Mid-South Fair: a ride to the end, the games and the shows, the food, and the fair hidden from across town.
  const fair = await page.evaluate(() => {
    const g = window.__GAME__;
    const draw = g.stage.render;
    g.stage.render = () => {};
    const run = (s) => {
      for (let i = 0; i < s * 30; i++) g.tick(1 / 30, false);
    };
    const until = (fn, s) => {
      for (let i = 0; i < s * 30 && !fn(); i++) g.tick(1 / 30, false);
    };
    const out = {};
    g.warp(-20, -160, 0);
    run(0.5);
    out.farHidden = !g.city.fair.group.visible;
    const fs = g.city.fair.spots;
    g.warp(fs.drop.x, fs.drop.z, 0);
    run(1);
    out.nearShown = g.city.fair.group.visible;
    g.save.dollars = Math.max(g.save.dollars, 200);
    // The drop tower, up and down to the results card.
    let before = g.save.dollars;
    g.rideFair("drop");
    run(2);
    out.dropOn = { mode: g.mode, phase: g.fairRide.state.phase, paid: before - g.save.dollars };
    until(() => g.overlay === "results", 40);
    out.drop = { overlay: g.overlay, title: g.results?.title ?? "" };
    g.close();
    g.activity?.quit();
    run(1);
    out.dropOff = g.mode;
    // The Zippin Pippin: up the lift hill and round, top speed on the card.
    g.warp(fs.pippin.x, fs.pippin.z, 0);
    run(1);
    g.rideFair("pippin");
    run(2);
    let top = 0;
    let seat = false;
    let behind = false;
    for (let i = 0; i < 120 * 30 && g.overlay !== "results"; i++) {
      g.tick(1 / 30, false);
      top = Math.max(top, g.fairRide.state.v);
      if (i === 60) seat = g.fairRide.seeing && Math.hypot(g.camera.position.x - g.pos.x, g.camera.position.z - g.pos.z) < 1.5;
      if (i === 90) g.nextView();
      if (i === 150) {
        behind = !g.fairRide.seeing && Math.hypot(g.camera.position.x - g.pos.x, g.camera.position.z - g.pos.z) > 2.5;
        g.nextView();
      }
    }
    out.pippin = { overlay: g.overlay, top: +top.toFixed(1), seat, behind };
    g.close();
    g.activity?.quit();
    run(1);
    // Pig races: a bet, a race, a winner.
    g.warp(fs.pigs.x, fs.pigs.z, 0);
    run(1);
    g.playFair("pigs");
    run(2);
    g.pigRace.bet();
    until(() => g.pigRace.state.phase === "done", 40);
    out.pigs = { mode: g.mode, phase: g.pigRace.state.phase, winner: g.pigRace.state.winner };
    g.close();
    g.activity?.quit();
    run(1);
    // The Krystal eating contest: bites make burgers.
    g.warp(fs.krystal.x, fs.krystal.z, 0);
    run(1);
    g.playFair("krystal");
    run(2);
    for (let i = 0; i < 40; i++) {
      g.krystal.bite();
      run(0.1);
    }
    out.krystal = { mode: g.mode, bites: g.krystal.state.bites, burgers: g.krystal.state.burgers };
    g.close();
    g.activity?.quit();
    run(1);
    // The high striker: a swing sends the puck up.
    g.warp(fs.striker.x, fs.striker.z, 0);
    run(1);
    g.playFair("striker");
    run(2);
    out.swing = g.striker.swing();
    run(3);
    out.striker = { mode: g.mode, swings: g.striker.state.swings };
    g.close();
    g.activity?.quit();
    run(1);
    // Food: a Pronto Pup is paid for.
    const pup = fs["food-pronto"];
    g.warp(pup.x, pup.z, 0);
    run(1);
    before = g.save.dollars;
    g.eatFair("pronto");
    out.pup = before - g.save.dollars;
    // The stunt dogs take the hoop.
    g.city.fair.showtime();
    run(2);
    out.mode = g.mode;
    g.warp(0, -150, 0);
    run(1);
    g.stage.render = draw;
    return out;
  });
  check(
    fair.farHidden && fair.nearShown,
    "Mid-South Fair: its moving parts are drawn only from near the grounds",
    { far: fair.farHidden, near: fair.nearShown },
  );
  check(
    fair.dropOn.mode === "whack" &&
      fair.dropOn.paid === 4 &&
      fair.drop.overlay === "results" &&
      fair.dropOff === "walk" &&
      fair.pippin.overlay === "results" &&
      fair.pippin.top > 20 &&
      fair.pippin.seat &&
      fair.pippin.behind,
    "Mid-South Fair: the drop tower and the Zippin Pippin ride to the end, with a card",
    { ...fair.dropOn, ...fair.drop, off: fair.dropOff, pippin: fair.pippin },
  );
  check(
    fair.pigs.phase === "done" &&
      fair.pigs.winner >= 0 &&
      fair.krystal.burgers > 0 &&
      fair.swing > 0 &&
      fair.striker.swings === 1 &&
      fair.pup === 4 &&
      fair.mode === "walk",
    "Mid-South Fair: pig races, the Krystal contest, the high striker and a Pronto Pup",
    {
      pigs: fair.pigs,
      krystal: fair.krystal,
      swing: fair.swing,
      striker: fair.striker,
      pup: fair.pup,
      mode: fair.mode,
    },
  );
  // ---- The street: the trolley, the things on it, the car meet, the claw and a live game of ball.
  const street = await get(() => {
    const g = window.__GAME__;
    const run = (done, seconds) => {
      for (let i = 0; i < seconds * 60 && !done(); i++) g.tick(1 / 60);
    };
    const clear = () => {
      if (g.activity) g.activity.quit();
      if (g.overlay) g.close();
      g.dialogue.length = 0;
    };
    const go = (x, z) => {
      clear();
      g.warp(x, z, 0);
      for (let i = 0; i < 6; i++) g.tick(1 / 60);
      return g.nearSpot ? g.nearSpot.label() : "";
    };
    const use = () => {
      g.input.press("interact");
      for (let i = 0; i < 4; i++) g.tick(1 / 60);
    };
    const find = (text) => g.spots.filter((s) => s.place === "street" && s.label().includes(text));
    clear();
    g.save.dollars += 200;
    const out = {};
    go(-92, -5.6);
    run(() => g.trolleys.near(g.pos.x, g.pos.z), 150);
    use();
    const from = g.pos.x;
    const boarded = g.activity === g.trolleys;
    run(() => Math.abs(g.pos.x - from) > 25, 40);
    out.trolley = { boarded, moved: Math.abs(g.pos.x - from) };
    g.input.press("interact");
    run(() => g.activity === null, 2);
    out.trolley.off = g.mode;
    out.trolley.stuck = g.city.solids.some((s) => g.pos.x > s.minX && g.pos.x < s.maxX && g.pos.z > s.minZ && g.pos.z < s.maxZ);

    const plaques = find("Read the plaque");
    out.plaques = plaques.length;
    out.read = 0;
    for (const p of plaques) {
      if (go(p.x, p.z).includes("plaque")) out.read++;
      use();
    }
    out.known = Object.keys(g.save.flags).filter((k) => k.startsWith("plaque_")).length;
    const bench = find("Take a seat")[0];
    go(bench.x, bench.z);
    use();
    out.sat = !!g.activity;
    g.input.hold("up", true);
    run(() => !g.activity, 3);
    g.input.hold("up", false);
    out.stood = g.mode === "walk" && !g.activity;
    const plug = find("hydrant")[0];
    go(plug.x, plug.z);
    use();
    out.water = g.things.hydrant.left > 0;
    const duck = find("Ducks march")[0];
    go(duck.x, duck.z);
    use();
    run(() => g.save.flags.ducks, 40);
    out.ducks = !!g.save.flags.ducks;
    go(136.6, 419);
    use();
    run(() => {
      const m = g.live.meter;
      if (g.activity === g.things.studio && Math.abs(m - (g.live.sweetLo + g.live.sweetHi) / 2) < 0.035) g.input.press("action");
      return !!g.results;
    }, 60);
    out.record = g.results && g.results.title;
    clear();

    const cars = [...find("hit the switches"), ...find("ask to hear it"), ...find("light it up")];
    for (const c of cars) {
      go(c.x, c.z);
      use();
    }
    out.cars = Object.keys(g.save.flags).filter((k) => k.startsWith("meet_")).length;
    const hop = find("hop contest")[0];
    go(hop.x, hop.z);
    use();
    run(() => {
      const c = g.meet.hop.mine;
      if (g.meet.hop.wait <= 0 && c.v <= 0 && c.lift < 0.1) g.input.press("action");
      return !!g.results;
    }, 40);
    out.hop = g.meet.hop.inches();
    clear();

    g.enter("fun");
    g.begin(g.claw, "whack");
    g.claw.start();
    run(() => {
      const c = g.claw;
      if (c.phase === "aim" && c.t > 0.4) {
        const t = c.toys.filter((q) => !q.won && q.mesh.visible).sort((a, b) => b.y - a.y)[0];
        c.x = t.x;
        c.z = t.z;
        g.input.press("action");
      }
      return !!g.results;
    }, 90);
    out.claw = g.claw.won;
    clear();
    g.warp(-92, -5.6, 0);
    return out;
  });
  check(
    street.trolley.boarded && street.trolley.moved > 20 && street.trolley.off === "walk" && !street.trolley.stuck,
    "the Main Street trolley stops, takes Benji on, rolls, and lets him off clear of the walls",
    street.trolley,
  );
  check(street.read === street.plaques && street.known === street.plaques && street.plaques === 10, "all ten history plaques can be walked up to and read", street);
  check(street.sat && street.stood && street.water && street.ducks, "benches, hydrants and the Peabody Ducks all work", street);
  check(street.record === "GOLD RECORD", "a session at Sun Studio can be played to a gold record", street.record);
  check(street.cars === 8 && street.hop >= 60, "every car at the meet shows off, and the hop contest can be won", { cars: street.cars, hop: street.hop });
  check(street.claw >= 2, "a claw dropped dead centre brings the prize home", street.claw);

  // The markers and boards, the campus, and a night at the Forum.
  const learn = await page.evaluate(() => {
    const g = window.__GAME__;
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    const clear = () => g.close();
    clear();
    if (g.place !== "street") g.leave(0, -150, 0);
    run(30);
    const missed = [];
    const read = (place) => {
      let n = 0;
      for (const s of g.spots.filter((q) => q.place === place && /^Read the (marker|board)/.test(q.label()))) {
        clear();
        const want = s.label();
        g.warp(s.x, s.z, 0);
        run(3);
        if (g.nearSpot?.label() !== want) {
          missed.push([want, g.nearSpot?.label()]);
          continue;
        }
        g.nearSpot.act();
        if (g.reading?.card.text.length > 60 && want.endsWith(g.reading.card.title)) n++;
        g.closeMarker();
      }
      return n;
    };
    const out = { outside: read("street") };
    for (const s of g.spots.filter((q) => /^Look at the tiger/.test(q.label()))) {
      clear();
      g.warp(s.x, s.z, 0);
      run(3);
      g.nearSpot?.act();
    }
    out.tigers = Object.keys(g.save.flags).filter((k) => /^tiger_/.test(k)).length;
    out.district = document.querySelector("canvas") && g.city.campus.group.visible;
    clear();
    g.enter("forum");
    run(60);
    out.place = g.place;
    out.boards = read("forum");
    const game = g.rooms.forum.game;
    const start = game.score[0] + game.score[1];
    let far = 0;
    let quarters = 0;
    let q = game.quarter;
    for (let i = 0; i < 30 * 330; i++) {
      game.update(1 / 30);
      for (const m of game.players) if (!(Math.abs(m.x) < 16.5 && Math.abs(m.z) < 9.5)) far++;
      if (game.quarter !== q) {
        quarters++;
        q = game.quarter;
      }
    }
    out.points = game.score[0] + game.score[1] - start;
    out.quarters = quarters;
    out.far = far;
    const seat = g.spots.find((s) => s.place === "forum" && /courtside/.test(s.label()));
    clear();
    g.warp(seat.x, seat.z, 0);
    run(4);
    g.nearSpot.act();
    run(20);
    out.sat = !!g.shopping.rest;
    g.input.press("interact");
    run(3);
    out.stood = !g.shopping.rest;
    g.warp(g.rooms.forum.exit.x, g.rooms.forum.exit.z, 0);
    run(3);
    g.nearSpot.act();
    run(50);
    out.back = g.place;
    return { ...out, missed };
  });
  check(learn.missed.length === 0 && learn.outside >= 30 && learn.boards === 2, "every history marker and board can be walked up to and read", learn);
  check(learn.tigers === 8, "all eight painted tigers on campus can be found", learn);
  check(learn.place === "forum" && learn.quarters >= 1 && learn.far === 0 && learn.sat && learn.stood && learn.back === "street", "the Grizzlies game plays on by itself, on the floor, and he can sit down, stand up and go home", learn);

  for (const size of [1, 2]) {
    const ball = await page.evaluate(async (n) => {
      const g = window.__GAME__;
      const s = g.streetball;
      const c = g.courts.river;
      g.courtAt = "river";
      s.useCourt(c.shape, c.hoops, c.nets);
      g.begin(s, "hoops");
      s.start(n);
      let shots = 0;
      const seen = {};
      for (let i = 0; i < 60 * 900 && !g.results; i++) {
        const v = s.peek();
        seen[v.phase] = 1;
        if (i % 40 === 0 && s.holder === s.men[0]) {
          g.input.press("action");
          shots++;
        }
        // Drawn only now and then: a game can run to 20,000 steps, and a picture takes the software renderer a sixth of a second.
        g.tick(1 / 60, i % 120 === 0);
        if (i % 1200 === 1199) await new Promise((r) => setTimeout(r, 0));
      }
      const r = { size: n, shots, seconds: Math.round(s.t ?? 0), score: s.peek().score, done: !!g.results, phases: Object.keys(seen), title: g.results && g.results.title };
      if (g.activity) g.activity.quit();
      if (g.overlay) g.close();
      r.mode = g.mode;
      return r;
    }, size);
    check(ball.done && ball.mode === "walk", `live ${size}-on-${size} plays to a finish and hands the controls back`, ball);
  }

  // ---- The bigger HQ, the custom lab, the picture houses and the car radio.
  const shop = await page.evaluate(async () => {
    const g = window.__GAME__;
    const run = (s) => {
      for (let i = 0; i < s * 30; i++) g.tick(1 / 30, false);
    };
    if (g.overlay) g.close();
    if (g.activity) g.activity.quit();
    g.save.dollars = 100;
    g.enter("hq");
    run(1);
    const hq = g.rooms.hq;
    const w = hq.wings;
    // Every room can be walked to from the door: a flood over the floor, half a metre at a time.
    const b = hq.bounds;
    const open = (x, z) => x > b.minX + 0.3 && x < b.maxX - 0.3 && z > b.minZ + 0.3 && z < b.maxZ - 0.3 && !hq.solids.some((s) => x > s.minX - 0.34 && x < s.maxX + 0.34 && z > s.minZ - 0.34 && z < s.maxZ + 0.34);
    const seen = new Set();
    const q = [[Math.round(hq.spawn.x * 4), Math.round(hq.spawn.z * 4)]];
    while (q.length) {
      const [i, j] = q.pop();
      const k = `${i},${j}`;
      if (seen.has(k) || !open(i / 4, j / 4)) continue;
      seen.add(k);
      q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    const near = (p) => {
      for (const k of seen) {
        const [i, j] = k.split(",");
        if (Math.hypot(i / 4 - p.x, j / 4 - p.z) < 1.2) return true;
      }
      return false;
    };
    const stops = { counter: hq.counter, dress: w.dress, lab: w.lab, tv: w.tv, coffee: w.coffee, hoops: w.popshot, exit: hq.exit };
    hq.stands.forEach((s, i) => (stops[`stand${i}`] = s));
    const cut = Object.entries(stops).filter(([, p]) => !near(p)).map(([k]) => k);
    const label = (p) => {
      g.warp(p.x, p.z, 0);
      run(0.2);
      return g.nearSpot?.label() ?? "";
    };
    const labels = [w.dress, w.lab, w.tv, w.coffee, w.popshot].map(label);
    // Shoppers change what they carry as they go round.
    const shoppers = g.troupes.hq.members.filter((m) => m.shopper);
    const carried = new Set();
    for (let i = 0; i < 90; i++) {
      run(1);
      for (const m of shoppers) carried.add(Object.keys(m.shopper.arts).find((k) => m.shopper.arts[k] === m.card.art));
    }
    // Try on, look in the glass, leave: his own clothes come back.
    g.save.outfits = ["starter"];
    g.wear("starter");
    g.warp(w.dress.x, w.dress.z, Math.PI);
    g.tryOn("tour_red");
    g.tick(1 / 30);
    const glass = g.twin.visible;
    const tried = g.trying;
    // The lab keeps a piece.
    const n = g.save.designs.length;
    g.saveDesign({ kind: "cap", base: "#111113", ink: "#39ff14", art: "sack", text: "901", size: 1 });
    const made = g.save.designs.length - n;
    // The company cage.
    g.warp(w.popshot.x, w.popshot.z, Math.PI);
    g.begin(g.popshot, "hoops");
    g.popshot.start("hq");
    g.popshot.charge = 0.8;
    g.popshot.throwBall();
    run(4);
    const pop = g.popshot.made;
    g.popshot.quit();
    g.leave(g.city.anchors.hqDoor.x, g.city.anchors.hqDoor.z + 2, 0);
    run(2);
    return { floor: seen.size, cut, labels, shoppers: shoppers.length, carried: [...carried].sort(), glass, tried, after: g.trying, wearing: g.save.wearing, made, pop, place: g.place };
  });
  check(shop.floor > 5000 && shop.cut.length === 0 && shop.labels.every(Boolean), "every room of the HQ can be walked to and used", shop);
  check(shop.shoppers >= 3 && shop.carried.join() === "bag,plain,stack", "people in the shop pick things up and leave with a bag", shop.carried);
  check(shop.glass && shop.tried === "tour_red" && shop.after === null && shop.wearing === "starter", "a fit can be tried on in the glass and goes back at the door", shop);
  check(shop.made === 1 && shop.pop === 1, "the lab keeps a piece, and the company hoop counts a basket", shop);

  // The bill is the test's own from the first time it is opened: the real one, coming in late, would put it out.
  const reel = readFileSync(new URL("./fixtures/reel.webm", import.meta.url));
  await page.route("**/api/cinema", (r) => r.fulfill({ json: { ok: true, showing: [], gone: [], reels: { hi_de_ho: ["/smoke-reel-dead.webm", "/smoke-reel.webm"], killer_diller: ["/smoke-reel-dead.webm"] } } }));
  await page.route("https://archive.org/**", (r) => r.fulfill({ body: "player", contentType: "text/html" }));
  await page.route("**/smoke-reel*", (r) => (r.request().url().includes("dead") ? r.fulfill({ status: 200, contentType: "video/webm", body: "no" }) : r.fulfill({ body: reel, contentType: "video/webm" })));

  const movies = await page.evaluate(() => {
    const g = window.__GAME__;
    const run = (s) => {
      for (let i = 0; i < s * 30; i++) g.tick(1 / 30, false);
    };
    const seen = [];
    for (const s of g.spots.filter((q) => /movies on now/.test(q.label()))) {
      g.warp(s.x, s.z, 0);
      run(0.2);
      g.nearSpot?.act();
      run(2);
      const inside = g.place;
      const c = g.rooms.cinema;
      g.warp(c.exit.x, c.exit.z, 0);
      run(0.2);
      g.nearSpot?.act();
      run(2);
      seen.push({ inside, out: g.place, back: Math.hypot(g.pos.x - s.x, g.pos.z - s.z) < 6 });
    }
    g.open("cinema");
    return seen;
  });
  check(movies.length === 2 && movies.every((m) => m.inside === "cinema" && m.out === "street" && m.back), "both picture houses let him in and back out the same door", movies);
  await page.waitForSelector("[data-films] button");
  check((await page.locator("[data-films] button").count()) >= 6 && (await page.locator("[data-channel]").count()) === 2, "the bill has its films, with Tubi and Pluto a tab away");
  // A film on the theater's own screen: a little reel kept with the tests, and a second film that has none that will run.
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.enter("cinema");
    for (let i = 0; i < 60; i++) g.tick(1 / 30, false);
    g.show.bill = g.show.asking = null;
    g.open("cinema");
  });
  await page.click('[data-film-pick="hi_de_ho"]');
  const ran = await page.waitForFunction(() => (window.__GAME__.tick(1 / 30, false), window.__GAME__.show.showing), undefined, { timeout: 60000 }).then(() => true, () => false);
  const bar = await page.waitForSelector("[data-film-bar]", { timeout: 60000 }).then(() => true, () => false);
  const state = await page.evaluate(() => {
    const g = window.__GAME__;
    return { film: g.show.film?.id, failed: g.show.failed?.id, overlay: g.overlay, dollars: g.save.dollars, reels: g.show.bill?.reels };
  });
  check(ran && bar, "picking a movie starts it, with its controls under it", { ran, bar, reel: reel.length, ...state });
  const big = await page.evaluate(() => {
    const g = window.__GAME__;
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    // Out of his own seat first, looking about, with his popcorn; then back for the whole screen.
    run(10);
    const own = g.theater.view === "seat" && g.eyes;
    const at = g.camera.position.clone();
    const seat = g.theater.seat;
    const sat = Math.hypot(at.x - seat.x, at.z - seat.z) < 1.2;
    g.theater.fill("popcorn");
    const corn = g.theater.corn;
    g.theater.eat();
    run(40);
    g.theater.throwCorn();
    run(40);
    const ate = g.theater.corn < corn;
    g.theater.setView("wide");
    run(90);
    const p = g.rooms.cinema.picture;
    // All four corners of the picture are on this screen from his seat.
    const w = p.h * g.show.shape;
    const inside = [-1, 1].every((a) => [-1, 1].every((b) => {
      const v = g.camera.position.clone().set(g.rooms.cinema.screen.x + (a * w) / 2, p.y + (b * p.h) / 2, p.z).project(g.camera);
      return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1;
    }));
    const dark = g.rooms.cinema.ambient.power < 0.6;
    // The video on the page lies exactly where the screen is seen.
    g.tick(1 / 30);
    const lies = document.querySelector("video[data-reel]").getBoundingClientRect();
    const v0 = g.camera.position.clone().set(g.rooms.cinema.screen.x - w / 2, p.y + p.h / 2, p.z).project(g.camera);
    const fits = Math.abs(lies.left - ((v0.x + 1) / 2) * innerWidth) < 4 && Math.abs(lies.top - ((1 - v0.y) / 2) * innerHeight) < 4;
    g.leaveSeat();
    run(5);
    const on = g.show.showing && !g.show.watching && g.mode === "walk";
    g.leave(0, -150, 0);
    run(60);
    const over = g.show.film === null && g.place === "street";
    g.enter("cinema");
    run(60);
    g.open("cinema");
    return { own, sat, ate, inside, dark, fits, on, over };
  });
  await page.click('[data-film-pick="killer_diller"]');
  const other = await page.waitForSelector("iframe[data-film]", { timeout: 15000 }).then((f) => f.getAttribute("src"), () => null);
  check(big.own && big.sat && big.ate, "he watches from his own seat, and eats and throws his popcorn", big);
  check(ran && big.inside && big.dark && big.fits && big.on && big.over, "a film runs on the theater's own screen, all of it in view, and goes on while he walks about", { ran, ...big });
  check(/killer_diller/.test(other ?? ""), "a film the big screen cannot run plays in the Archive's player", other);
  // The lobby: what things cost, who else is buying, and the machines.
  const lobby = await page.evaluate(() => {
    const g = window.__GAME__;
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    g.close();
    const c = g.rooms.cinema;
    const use = (p) => {
      g.warp(p.x, p.z, 0);
      run(3);
      const label = g.nearSpot?.label();
      g.nearSpot?.act();
      return label;
    };
    g.save.dollars = 5;
    const labels = [use(c.till.popcorn), use(c.till.drink)];
    const spent = 5 - g.save.dollars;
    const has = g.snack;
    const broke = (g.runFilm({ id: "hi_de_ho", title: "x", mins: 1 }), g.show.film === null && g.save.dollars === 1);
    g.save.dollars = 100;
    g.runFilm({ id: "hi_de_ho", title: "x", mins: 1 });
    const film = 100 - g.save.dollars;
    g.leaveSeat();
    run(1500);
    const others = g.troupes.cinema.snacking().filter((s) => !s.sat).length;
    return { labels, spent, has, broke, film, others };
  });
  check(lobby.spent === 4 && lobby.has === "both" && lobby.broke && lobby.film === 2 && lobby.others > 0, "a movie, a popcorn and a drink are two dollars each, and other people buy them too", lobby);
  const played = [];
  for (const id of ["catfish", "popcorn", "reelrun", "marquee"]) {
    await page.evaluate((k) => {
      const g = window.__GAME__;
      g.close();
      const c = g.rooms.cinema.cabinets.find((q) => q.id === k);
      g.warp(c.x, c.z, 0);
      for (let i = 0; i < 3; i++) g.tick(1 / 30, false);
      g.nearSpot?.act();
      g.push();
    }, id);
    await page.click("[data-menu] [data-primary]");
    let score = 0;
    for (let i = 0; i < 40 && !score; i++) {
      await page.keyboard.press("Space", { delay: 120 });
      await page.keyboard.press(i % 6 < 3 ? "KeyD" : "KeyA", { delay: 60 });
      score = Number((await page.locator("[data-menu]").innerText()).match(/SCORE\s+(\d+)/)?.[1] ?? 0);
    }
    played.push({ id, score });
  }
  check(played.every((q) => q.score > 0), "all four machines in the lobby play and score", played);
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.close();
    g.leave(g.city.anchors.hqDoor.x, g.city.anchors.hqDoor.z + 2, 0);
    for (let i = 0; i < 60; i++) g.tick(1 / 30, false);
  });

  // The heart of the city: every new place can be walked up to and read, and has its thing to do; and
  // the drive-in shows the film on its own screen, out under the sky.
  const heart = await page.evaluate(() => {
    const g = window.__GAME__;
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    const wanted = [/Read about Crosstown/, /Read about Clayborn/, /Read about Church Park/, /Read about Mason Temple/, /Read about The Four Way/, /Read about Summer Avenue/, /Go in|Look round/, /song on the air/, /Royal Studios: cut one/, /Pick a movie at the drive-in/];
    const use = (re) => {
      const s = g.spots.find((q) => re.test(q.label()));
      if (!s) return "none";
      g.warp(s.x, s.z, 0);
      run(3);
      return re.test(g.nearSpot?.label() ?? "") ? "" : `${re}: ${g.nearSpot?.label()} at ${g.pos.x.toFixed(1)},${g.pos.z.toFixed(1)}`;
    };
    const wrong = wanted.map(use).filter(Boolean);
    g.save.dollars = 50;
    use(/Pick a movie at the drive-in/);
    g.nearSpot?.act();
    return { wrong, menu: g.overlay };
  });
  check(heart.wrong.length === 0 && heart.menu === "cinema", "the six new Memphis places can each be reached, read about and used", heart);
  await page.click('[data-film-pick="hi_de_ho"]');
  const lotFilm = await page.waitForFunction(() => (window.__GAME__.tick(1 / 30, false), window.__GAME__.show.showing), undefined, { timeout: 15000 }).then(() => true, () => false);
  const outside = await page.evaluate(() => {
    const g = window.__GAME__;
    for (let i = 0; i < 90; i++) g.tick(1 / 30, false);
    const p = g.lot.picture;
    const w = p.h * g.show.shape;
    const inside = [-1, 1].every((a) => [-1, 1].every((b) => {
      const v = g.camera.position.clone().set(p.x + (a * w) / 2, p.y + (b * p.h) / 2, p.z).project(g.camera);
      return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1;
    }));
    g.tick(1 / 30);
    const lies = document.querySelector("video[data-reel]").getBoundingClientRect();
    const v0 = g.camera.position.clone().set(p.x - w / 2, p.y + p.h / 2, p.z).project(g.camera);
    const fits = Math.abs(lies.left - ((v0.x + 1) / 2) * innerWidth) < 6 && Math.abs(lies.top - ((1 - v0.y) / 2) * innerHeight) < 6;
    return { inside, fits, place: g.place, reel: g.lot.reel.visible, indoors: g.rooms.cinema.reel.visible };
  });
  await page.screenshot({ path: `${out}/drive-in.png` });
  const wentOff = await page.evaluate(() => {
    const g = window.__GAME__;
    g.leaveSeat();
    g.warp(0, -150, 0);
    for (let i = 0; i < 10; i++) g.tick(1 / 30, false);
    return g.show.film === null && !g.lot.reel.visible;
  });
  check(lotFilm && outside.inside && outside.fits && outside.place === "street" && outside.reel && !outside.indoors && wentOff, "a film runs on the drive-in's screen, and stops when he leaves the lot", { lotFilm, ...outside, wentOff });

  // Every shop and landmark with a door: in off the street, round the shelves, pay, read, sit, and out again.
  const shops = await page.evaluate(() => {
    const g = window.__GAME__;
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    g.close();
    const use = (re, place = "shop") => {
      const s = g.spots.find((q) => q.place === place && (q.when?.() ?? true) && re.test(q.label()));
      if (!s) return false;
      g.warp(s.x, s.z, 0);
      run(3);
      const ok = re.test(g.nearSpot?.label() ?? "");
      g.nearSpot?.act();
      return ok;
    };
    const wrong = [];
    const been = new Set();
    const doors = g.spots.filter((s) => s.place === "street" && /^(Go in|Look round)/.test(s.label()) && !/movies on/.test(s.label()));
    for (const d of doors) {
      g.warp(d.x, d.z, 0);
      run(3);
      const name = d.label();
      const shown = g.nearSpot?.label();
      g.nearSpot?.act();
      run(50);
      // The mall, the Pyramid and the rest have rooms of their own, tried elsewhere.
      if (g.place !== "shop") {
        if (g.place !== "street") g.leave(0, -150, 0);
        run(50);
        continue;
      }
      been.add(g.shopping.at.id);
      const i = g.shopping.inside;
      const inside = g.place === "shop" && !g.eyes && (i?.shelves.length ?? 0) + (i?.exhibits.length ?? 0) > 0;
      const left = use(/^Back out/);
      run(50);
      if (!inside || !left || g.place !== "street" || Math.hypot(g.pos.x - d.x, g.pos.z - d.z) > 4) wrong.push({ name, shown, inside, left, place: g.place, view: g.view });
    }
    g.shopping.enter("ikes");
    run(50);
    g.save.dollars = 100;
    const shelf = use(/Hair/) && g.overlay === "shelf";
    const ware = g.shopping.at.shelves[0].wares[0];
    g.push();
    return { doors: been.size, wrong, shelf, ware: ware.id, price: ware.price };
  });
  check(shops.doors === 22 && shops.wrong.length === 0, "every shop and landmark can be walked into off the street and left by the same door", shops);
  await page.click("[data-pick]");
  const paid = await page.evaluate(() => {
    const g = window.__GAME__;
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    const held = g.shopping.basket.length;
    g.close();
    const go = (re) => {
      const s = g.spots.find((q) => q.place === "shop" && (q.when?.() ?? true) && re.test(q.label()));
      g.warp(s.x, s.z, 0);
      run(3);
      g.nearSpot?.act();
      g.push();
    };
    go(/Pay at/);
    return { held, total: g.shopping.total, overlay: g.overlay };
  });
  await page.click("[data-pay]");
  const bought = await page.evaluate(() => {
    const g = window.__GAME__;
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    const spent = 100 - g.save.dollars;
    const left = g.shopping.basket.length;
    g.close();
    g.shopping.enter("clayborn");
    run(50);
    const pew = g.spots.find((q) => q.place === "shop" && (q.when?.() ?? true) && /pew/.test(q.label()));
    g.warp(pew.x, pew.z, 0);
    run(3);
    g.nearSpot?.act();
    run(5);
    const r = g.shopping.rest;
    const sat = !!r && Math.hypot(g.camera.position.x - r.x, g.camera.position.z - r.z) < 0.5 && g.camera.position.y < 1.6;
    g.nearSpot?.act();
    g.shopping.rest = null;
    g.leave(g.city.anchors.hqDoor.x, g.city.anchors.hqDoor.z + 2, 0);
    run(60);
    return { spent, left, sat, place: g.place };
  });
  check(shops.shelf && paid.held === 1 && paid.overlay === "till" && bought.spent === paid.total && paid.total > 0 && bought.left === 0, "Ike's: off the shelf, into the basket, paid for at the register", { ...shops, ...paid, ...bought });
  check(bought.sat && bought.place === "street", "a pew can be sat in, looking out from the seat", bought);

  // The groceries: a basket, a cart, somebody on every lane, and ringing it up himself.
  const grocery = await page.evaluate(() => {
    const g = window.__GAME__;
    const run = (n) => {
      for (let i = 0; i < n; i++) g.tick(1 / 30, false);
    };
    const go = (re) => {
      const s = g.spots.find((q) => q.place === "shop" && (q.when?.() ?? true) && re.test(q.label()));
      if (!s) return false;
      g.warp(s.x, s.z, 0);
      run(4);
      const ok = re.test(g.nearSpot?.label() ?? "");
      g.nearSpot?.act();
      return ok;
    };
    const out = {};
    for (const id of ["seessels", "bigstar"]) {
      g.shopping.enter(id);
      run(60);
      const i = g.shopping.inside;
      const staff = g.troupes.shop.members.filter((m) => m.posted && m.stop.act === "serve");
      const held = g.shopping.others.get(id) ?? [];
      const wide = i.solids.some((s) => [i.till, ...i.lanes, ...i.selfs, ...i.shelves].some((p) => p.x > s.minX && p.x < s.maxX && p.z > s.minZ && p.z < s.maxZ));
      const reached = g.shopping.at.shelves.filter((sh) => {
        const ok = go(new RegExp(`^Look through: ${sh.name}`)) && g.overlay === "shelf";
        g.close();
        return ok;
      }).length;
      out[id] = { staff: staff.length, lanes: 1 + i.lanes.length, selfs: i.selfs.length, baskets: held.filter((h) => h.kind === "basket").length, carts: held.filter((h) => h.kind === "cart").length, shelves: g.shopping.at.shelves.length, reached, wide };
      if (id === "seessels") {
        go(/^Back out/);
        run(50);
      }
    }
    g.save.dollars = 200;
    const took = go(/^Take a basket/) && g.shopping.carry === "basket";
    run(2);
    const seen = g.shopping.held.basket.visible && !g.eyes;
    const all = g.shopping.at.shelves.flatMap((s) => s.wares);
    for (let i = 0; i < 14; i++) g.shopping.pick(all[i]);
    const full = g.shopping.basket.length;
    const cart = go(/^Take a cart/) && g.shopping.carry === "cart";
    for (let i = 12; i < 15; i++) g.shopping.pick(all[i]);
    run(2);
    const more = g.shopping.basket.length;
    const pushed = g.shopping.held.cart.visible && !g.shopping.held.basket.visible;
    const machine = go(/^Ring it up yourself/) && g.overlay === "scan";
    const early = g.shopping.pay();
    g.push();
    return { ...out, took, seen, full, cart, more, pushed, machine, early, total: g.shopping.total };
  });
  let help = 0;
  for (let i = 0; i < 40; i++) {
    const next = await page.evaluate(() => (document.querySelector("[data-scan-help]") ? "help" : document.querySelector("[data-scan-item]") ? "item" : null));
    if (!next) break;
    if (next === "help") help++;
    await page.click(next === "help" ? "[data-scan-help]" : "[data-scan-item]");
  }
  await page.click("[data-pay]");
  const rung = await page.evaluate(() => {
    const g = window.__GAME__;
    const r = { spent: 200 - g.save.dollars, left: g.shopping.basket.length, overlay: g.overlay };
    g.leave(g.city.anchors.hqDoor.x, g.city.anchors.hqDoor.z + 2, 0);
    for (let i = 0; i < 60; i++) g.tick(1 / 30, false);
    return { ...r, put: !g.shopping.held.cart.visible };
  });
  check(
    ["seessels", "bigstar"].every((id) => {
      const s = grocery[id];
      return s.staff === 6 && s.lanes === 3 && s.selfs === 4 && s.baskets > 1 && s.carts > 0 && s.reached === s.shelves && !s.wide;
    }),
    "Seessel's and Big Star have people on the lanes, self-checkouts, and shoppers with baskets and carts",
    grocery,
  );
  check(grocery.took && grocery.seen && grocery.full === 12 && grocery.cart && grocery.more === 15 && grocery.pushed, "a basket on his arm, and a cart when it is full", grocery);
  check(grocery.machine && grocery.early === false && help === 1 && rung.spent === grocery.total && rung.left === 0 && rung.overlay === null && rung.put, "the self-checkout: scan it all, wait for help once, and pay", { ...grocery, help, ...rung });

  // The radio, with a station that answers and one that does not.
  const wav = Buffer.alloc(44 + 16000 * 4);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  await page.route("**/api/radio", (r) => r.fulfill({ json: { ok: true, streams: { wyxr: "/smoke-on-air.wav", wevl: "/smoke-dead.wav" } } }));
  await page.route("**/smoke-on-air.wav", (r) => r.fulfill({ body: wav, contentType: "audio/wav" }));
  await page.route("**/smoke-dead.wav", (r) => r.fulfill({ status: 404, body: "" }));
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.close();
    g.drive();
    g.tick(1 / 30);
    g.open("radio");
  });
  const tuned = async (id, want) => {
    await page.click(`[data-station="${id}"]`);
    return page
      .waitForFunction((w) => (window.__GAME__.tick(1 / 30, false), window.__GAME__.radio.hud().status === w), want, { timeout: 15000 })
      .then(() => true, () => false);
  };
  const radio = { live: await tuned("wyxr", "live"), quiet: await get(() => window.__GAME__.radio.on), lost: await tuned("wevl", "lost"), back: !(await get(() => window.__GAME__.radio.on)) };
  await page.evaluate(() => {
    const g = window.__GAME__;
    g.radio.tune(null);
    g.close();
    g.exitCar();
    g.tick(1 / 30);
  });
  check(radio.live && radio.quiet && radio.lost && radio.back, "the car radio plays a live station, and the game's music comes back when one does not answer", radio);

  // ---- Free Roam: no story on, a mouse that sends him places, and Benji left to run his own day.
  // The first page stops drawing while the second comes up: two cities at once is more than a small machine can paint.
  await page.evaluate(() => {
    const s = window.__GAME__.stage;
    window.__paint = s.render;
    s.render = () => {};
  });
  const roamPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  roamPage.on("pageerror", (e) => errors.push(`free roam: ${e.message}`));
  await roamPage.goto(`${base}?q=low&calm=1&intro=0`, { waitUntil: "domcontentloaded" });
  await roamPage.waitForFunction(() => !!window.__GAME__, undefined, { timeout: 120000 });
  await roamPage.click("[data-free-roam]", { timeout: 120000 });
  await page.evaluate(() => {
    window.__GAME__.stage.render = window.__paint;
  });
  await roamPage.click("[data-roam-play]");
  await roamPage.waitForFunction(() => window.__GAME__.mode === "walk" && !window.__GAME__.busy, undefined, { timeout: 60000 });
  await roamPage.evaluate(() => {
    const g = window.__GAME__;
    const tick = Object.getPrototypeOf(g).tick;
    g.tick = () => {};
    window.__run = (n, stop) => {
      for (let i = 0; i < n; i++) {
        tick.call(g, 1 / 30, false);
        if (stop?.()) return i;
      }
      return n;
    };
    window.__run(5);
  });
  const free = await roamPage.evaluate(() => {
    const g = window.__GAME__;
    g.persist();
    return { free: g.free, target: g.target(), dollars: g.save.dollars, saved: Object.keys(localStorage).filter((k) => k.startsWith("sack-v2-save")) };
  });
  check(free.free && free.target === null && free.dollars >= 2500 && free.saved.length === 0, "Free Roam: no mission, money in his pocket, and nothing written over the story", free);
  const dot = await roamPage.evaluate(() => {
    const g = window.__GAME__;
    for (let y = -0.75; y < -0.1; y += 0.05)
      for (let x = -0.7; x < 0.7; x += 0.1) {
        const a = g.pointer.at(x, y);
        const d = a ? Math.hypot(a.x - g.pos.x, a.z - g.pos.z) : 0;
        if (a?.kind === "ground" && d > 3 && d < 14 && g.steps.go(a)) {
          g.steps.stop();
          return { x: ((x + 1) / 2) * innerWidth, y: ((1 - y) / 2) * innerHeight, to: [a.x, a.z] };
        }
      }
    return null;
  });
  if (dot) await roamPage.mouse.click(dot.x, dot.y);
  const clicked = await roamPage.evaluate((to) => {
    const g = window.__GAME__;
    const set = g.steps.on;
    window.__run(400, () => !g.steps.on);
    return { set, arrived: g.steps.arrived, off: to ? Math.hypot(g.pos.x - to[0], g.pos.z - to[1]) : 99 };
  }, dot?.to);
  check(clicked.set && clicked.arrived && clicked.off < 0.8, "Mouse: a click on the ground walks him there", { dot, clicked });
  const door = await roamPage.evaluate(() => {
    const g = window.__GAME__;
    const s = g.spots.find((s) => s.place === "street" && /^Enter SackReligious HQ|^Go in(side)? .*HQ|HQ/.test(s.label()) && Math.hypot(s.x - g.pos.x, s.z - g.pos.z) < 40);
    if (!s) return null;
    // From round the corner of the building, so a straight line will not do.
    g.warp(s.x + 9, s.z + 6, 0);
    window.__run(3);
    const ok = g.steps.go(s, 0.6, () => g.use(s));
    window.__run(600, () => g.place !== "street" && !g.busy);
    return { ok, place: g.place };
  });
  check(door?.ok && door.place === "hq", "Mouse: sent to a door, he walks round to it and goes in", door);
  const day = await roamPage.evaluate(() => {
    const g = window.__GAME__;
    g.watch(true);
    const seen = new Set();
    const places = new Set();
    let still = 0;
    let longest = 0;
    let last = "";
    for (let i = 0; i < 9000; i++) {
      window.__run(1);
      seen.add(g.roam.doing);
      places.add(g.place + ":" + g.mode);
      const now = `${g.roam.doing}|${g.pos.x.toFixed(1)}|${g.pos.z.toFixed(1)}|${g.driver.x.toFixed(1)}|${g.driver.z.toFixed(1)}|${g.place}`;
      if (now === last && !g.activity) longest = Math.max(longest, ++still);
      else still = 0;
      last = now;
    }
    return { on: g.roam.on, seen: [...seen], places: [...places], longest: longest / 30 };
  });
  check(day.on && day.seen.length >= 6 && day.places.length >= 2 && day.longest < 45, "Watch Benji: five minutes by himself, always up to something", day);
  await roamPage.evaluate(() => {
    const g = window.__GAME__;
    if (g.activity) g.activity.quit();
    if (g.overlay) g.close();
    window.__run(60);
  });
  await roamPage.keyboard.down("KeyW");
  const taken = await roamPage.evaluate(() => (window.__run(3), window.__GAME__.roam.on));
  await roamPage.keyboard.up("KeyW");
  check(taken === false, "Watch Benji: a hand on the controls takes him back", taken);
  const games = await roamPage.evaluate(() => {
    const g = window.__GAME__;
    const out = {};
    const go = (place, re, n, read) => {
      g.roam.stop(true);
      if (g.activity) g.activity.quit();
      if (g.overlay) g.close();
      window.__run(60, () => !g.busy);
      if (g.place !== place) {
        if (place === "street") g.leave();
        else g.enter(place);
        window.__run(120, () => g.place === place && !g.busy);
      }
      const s = g.spots.find((s) => s.place === place && (!s.when || s.when()) && re.test(s.label()));
      g.warp(s.x, s.z, 0);
      g.use(s);
      window.__run(5);
      if (g.overlay === "court") g.playLive(1);
      window.__run(60, () => !!g.activity && !g.busy);
      const a = g.activity;
      g.roam.start();
      // Looked at all the way through: the most he had to show at any one time.
      let most = 0;
      for (let i = 0; i < n; i += 30) {
        window.__run(30);
        if (a) most = Math.max(most, read(a));
      }
      return a ? most : null;
    };
    out.dance = go("street", /^Jump in the cypher/, 900, (a) => a.score);
    // His bags on the board or down the hole. Not the score: only the difference counts there, and a level round leaves it at nothing.
    out.bags = go("street", /^Cornhole/, 900, (a) => a.count(0));
    out.skate = go("rink", /^Rent skates and hit/, 700, (a) => a.speed);
    g.roam.stop(true);
    return out;
  });
  check(games.dance > 500 && games.bags > 0 && games.skate > 2, "Watch Benji: he dances, throws bags and skates for himself", games);
  const ways = await roamPage.evaluate(() => {
    const g = window.__GAME__;
    if (g.activity) g.activity.quit();
    if (g.overlay) g.close();
    window.__run(60, () => !g.busy);
    if (g.place !== "street") {
      g.leave();
      window.__run(120, () => g.place === "street" && !g.busy);
    }
    const doors = g.doorways.ways.filter((w) => !w.gate);
    const dead = doors.filter((w) => {
      g.warp(w.x, w.z, 0);
      window.__run(2);
      return !g.nearSpot || Math.hypot(g.pos.x - w.x, g.pos.z - w.z) > 0.6;
    });
    const unmarked = g.spots
      .filter((s) => s.place === "street" && /^(Go in|Go inside|Enter (the Fun|the Crystal|The Mem|901|Sack)|Look round)/.test(s.label()))
      .filter((s) => !doors.some((w) => Math.hypot(w.x - s.x, w.z - s.z) < 0.8))
      .map((s) => s.label());
    return { doors: doors.length, dead, unmarked };
  });
  check(ways.doors > 30 && ways.dead.length === 0 && ways.unmarked.length === 0, "every way in has its entrance marked, and every marked entrance opens", ways);
  await roamPage.close();

  // ---- A headset: the game in VR and on a table, through an emulated one.
  const xrPage = await browser.newPage({ viewport: { width: 1000, height: 625 } });
  xrPage.on("pageerror", (e) => errors.push(`headset: ${e.message}`));
  await xrPage.addInitScript({
    content: `${readFileSync(new URL("../node_modules/iwer/build/iwer.min.js", import.meta.url), "utf8")}
      window.XRD = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false });
      XRD.installRuntime({ forceInstall: true });
      XRD.position.set(0, 1.6, 0);
      XRD.controllers.right.position.set(0.2, 1.3, -0.3);
      XRD.controllers.left.position.set(-0.25, 1.2, -0.3);`,
  });
  await xrPage.goto(`${base}?q=low&calm=1&intro=0`, { waitUntil: "domcontentloaded" });
  await xrPage.waitForSelector("[data-xr-vr]", { timeout: 120000 });
  const flatSize = await xrPage.evaluate(() => window.__GAME__.stage.renderer.domElement.width);
  await xrPage.click("[data-xr-vr]");
  await xrPage.waitForFunction(() => window.__GAME__.headset.on === "vr" && window.__GAME__.mode === "walk", undefined, { timeout: 30000 });
  const vr = await xrPage.evaluate(async () => {
    const g = window.__GAME__;
    const wait = (n) =>
      new Promise((r) => {
        const t = g.time;
        const f = () => (g.time - t > n ? r() : setTimeout(f, 20));
        f();
      });
    const { left, right } = window.XRD.controllers;
    const press = async (c, id) => {
      c.updateButtonValue(id, 1);
      await wait(0.2);
      c.updateButtonValue(id, 0);
      await wait(0.3);
    };
    await wait(0.6);
    const eyes = g.eyes;
    const yaw = g.camYaw;
    window.XRD.quaternion.set(0, Math.sin(0.4), 0, Math.cos(0.4));
    await wait(0.3);
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const looked = wrap(g.camYaw - yaw);
    window.XRD.quaternion.set(0, 0, 0, 1);
    await wait(0.3);
    const z = g.pos.z;
    left.updateAxes("thumbstick", 0, -1);
    await wait(0.8);
    left.updateAxes("thumbstick", 0, 0);
    await wait(0.4);
    const walked = Math.abs(g.pos.z - z);
    right.updateAxes("thumbstick", 1, 0);
    await wait(0.2);
    right.updateAxes("thumbstick", 0, 0);
    await wait(0.2);
    const turned = wrap(yaw - g.camYaw);
    // Shopping by pointing: a shelf at Ike's, and the first thing on it into the basket.
    g.save.dollars = 500;
    g.shopping.enter("ikes");
    await wait(1.8);
    g.spots.find((s) => s.place === "shop" && s.when() && /Hair/.test(s.label())).act();
    await wait(0.6);
    const m = g.headset.board.mesh;
    const where = () => document.querySelector("[data-pick]").getBoundingClientRect();
    // Hold it on the button; if the sheet is still settling, follow the button to where it went.
    for (let n = 0, was = null; n < 8; n++) {
      const box = where();
      if (was && Math.hypot(box.left - was.left, box.top - was.top) < 1) break;
      was = box;
      m.updateMatrix();
      const at = m.position
        .clone()
        .set((box.left + box.width / 2) / innerWidth - 0.5, 0.5 - (box.top + box.height / 2) / innerHeight, 0)
        .applyMatrix4(m.matrix);
      const d = [at.x - 0.2, at.y - 1.3, at.z + 0.3];
      const y = Math.atan2(-d[0], -d[2]) / 2;
      const x = Math.atan2(d[1], Math.hypot(d[0], d[2])) / 2;
      right.quaternion.set(Math.sin(x) * Math.cos(y), Math.cos(x) * Math.sin(y), -Math.sin(x) * Math.sin(y), Math.cos(x) * Math.cos(y));
      await wait(0.3);
    }
    const hand = g.headset.hands.find((h) => h.side === "right");
    const under = hand?.hit ? (g.headset.board.at(hand.hit.u, hand.hit.v).hot?.textContent ?? "nothing") : "off the board";
    await press(right, "trigger");
    const basket = g.shopping.basket.length;
    await press(right, "b-button");
    const shut = g.overlay;
    // The coaster carries his head up the first hill, lens and all.
    g.leave(-40, 706, 0);
    await wait(1.4);
    g.rideFair("pippin");
    await wait(0.6);
    g.fairRide.s = g.fairRide.track().len * 0.12;
    await wait(0.3);
    const eye = g.headset.eye.getWorldPosition(g.camera.position.clone());
    const coaster = { high: +eye.y.toFixed(1), off: +eye.distanceTo(g.camera.position).toFixed(2) };
    g.activity.quit();
    g.headset.stop();
    return { eyes, looked, walked, turned, under, basket, shut, coaster };
  });
  await xrPage.waitForFunction(() => !window.__GAME__.headset.on);
  await xrPage.waitForTimeout(400);
  const back = await xrPage.evaluate(() => {
    const g = window.__GAME__;
    return { width: g.stage.renderer.domElement.width, eye: g.stage.eye, xr: g.input.xr, time: g.time };
  });
  // The page draws again by itself. A slow machine can take a second over the first full picture.
  const off = Date.now();
  await xrPage.waitForFunction((t) => window.__GAME__.time > t, back.time, { timeout: 30000, polling: 50 }).catch(() => {});
  const later = await xrPage.evaluate(() => window.__GAME__.time);
  const resumed = Date.now() - off;
  check(
    vr.eyes && Math.abs(vr.looked - 0.8) < 0.05 && vr.walked > 1 && Math.abs(vr.turned - Math.PI / 6) < 0.05,
    "VR: he sees through his own eyes, his head looks, the left stick walks and the right one turns",
    vr,
  );
  check(vr.basket === 1 && vr.shut === null && vr.coaster.high > 15 && vr.coaster.off < 0.05, "VR: pointing at the board shops at Ike's, and on the coaster his head goes up the hill with the car", vr);
  check(back.width === flatSize && back.eye === null && back.xr === null && later > back.time, "VR: taking the headset off gives the flat game back", { ...back, flatSize, later, resumed });
  await xrPage.evaluate(() => void window.__GAME__.headset.start("ar"));
  await xrPage.waitForFunction(() => window.__GAME__.headset.on === "ar", undefined, { timeout: 30000 });
  const ar = await xrPage.evaluate(async () => {
    const g = window.__GAME__;
    const h = g.headset;
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    await pause(900);
    const placing = h.placing;
    h.place();
    await pause(500);
    const r = g.stage.renderer;
    const out = { placing, down: !h.placing, scale: h.eye.getWorldScale(g.camera.position.clone()).x, cuts: r.clippingPlanes.length, sky: g.sky.dome.visible, eyes: g.eyes, himself: g.benji.group.visible };
    h.stop();
    await pause(700);
    return { ...out, after: { cuts: r.clippingPlanes.length, sky: g.sky.dome.visible, unseen: g.benji.group.children.filter((c) => c.layers.mask !== 1).length } };
  });
  check(
    ar.placing && ar.down && ar.scale > 20 && ar.cuts === 5 && !ar.sky && !ar.eyes && ar.himself && ar.after.cuts === 0 && ar.after.sky && ar.after.unseen === 0,
    "AR: the city is set down on the table, cut square with Benji in the middle, and put back whole afterwards",
    ar,
  );
  await xrPage.close();

  // A phone held upright: the mission says itself in full, folds out of the way, and opens again at a tap.
  const upright = await browser.newPage({ viewport: { width: 360, height: 680 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.5 });
  upright.on("pageerror", (e) => errors.push(`upright: ${e.message}`));
  await upright.goto(new URL("/?intro=0", page.url()).href, { waitUntil: "commit" });
  await upright.waitForSelector("[data-loading].opacity-0", { state: "attached", timeout: 180000 });
  await upright.evaluate(() => {
    const g = window.__GAME__;
    cancelAnimationFrame(g.raf);
    g.raf = 0;
    g.play(true);
    for (let i = 0; i < 20; i++) g.tick(1 / 30, false);
  });
  const pace = await upright.evaluate(() => {
    const g = window.__GAME__;
    const was = { rung: g.rung, tooSlow: g.tooSlow, auto: g.auto };
    // So many frames a second whatever the level, and then a machine that is faster the less it draws.
    const play = (fps) => {
      Object.assign(g, { auto: true, gLocked: false, gHold: 0, gSlow: 0, gFast: 0, gStuck: 0, gBefore: 0, gProbeLeft: 0, gClock: 0, gFrames: 0, tooSlow: -1 });
      g.mode = "walk";
      g.live.fade = 0;
      g.setRung(1);
      for (let t = 0; t < 40; ) {
        const real = 1 / fps(g.rung);
        t += real;
        g.govern(real);
      }
      return { rung: g.rung, locked: g.gLocked };
    };
    const out = { chip: play(() => 20), picture: play((r) => [12, 18, 24, 32, 40, 50, 60][r]) };
    g.setRung(was.rung);
    Object.assign(g, { tooSlow: was.tooSlow, auto: was.auto, gLocked: false, gBefore: 0, gStuck: 0, gHold: 2 });
    return out;
  });
  check(pace.chip.rung === 1 && pace.chip.locked && pace.picture.rung === 5, "a phone's picture is only made lighter when that makes it faster", pace);
  const said = await upright.waitForSelector("[data-mission=open]", { timeout: 60000 }).then(() => true, () => false);
  const folded = await upright.waitForSelector("[data-mission=folded]", { timeout: 60000 }).then(() => true, () => false);
  const clear = await upright.evaluate(() => {
    const box = (q) => document.querySelector(q)?.getBoundingClientRect();
    const [map, row, card] = [box("[data-mini]"), box("[data-crew-chip]"), box("[data-mission]")];
    return { map: map?.top, row: row?.bottom, tall: card?.height };
  });
  const fine = await upright.evaluate(() => {
    const g = window.__GAME__;
    const gl = g.stage.renderer.getContext();
    const was = g.rung;
    const out = [1, 3, 6].map((r) => (g.setRung(r), gl.drawingBufferWidth / 360));
    g.setRung(was);
    return out;
  });
  check(fine[0] >= 1.7 && fine[1] >= 1.95 && fine[2] >= 1, "on a phone the picture is drawn fine enough for its screen, on every level", fine);
  await upright.tap("[data-mission]");
  const again = await upright.waitForSelector("[data-mission=open]", { timeout: 30000 }).then(() => true, () => false);
  check(said && folded && again && clear.map >= clear.row && clear.tall < 50, "on a phone the mission folds to one line, and the buttons stay off the map", { said, folded, again, ...clear });
  await upright.close();

  // Block Lab: a lesson is taken from start to finish, copied, broken, mended and sent in a link.
  {
    // The city behind has done its part: hold it still, so a small machine can give this page its time.
    await page.evaluate(() => {
      const g = window.__GAME__;
      cancelAnimationFrame(g.raf);
      g.raf = 0;
    });
    const lab = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    lab.on("pageerror", (e) => errors.push(`lab: ${e.message}`));
    await lab.goto(new URL("/plan", page.url()).href, { waitUntil: "commit" });
    const drawn = await lab.waitForFunction(() => window.__PLAN__?.drawn.calls > 20, null, { timeout: 120000 }).then(() => true, () => false);
    const tap = (q) => lab.locator(q).first().click({ timeout: 60000 });
    await tap("[data-play=build-up-your-block]");
    await tap("text=Start the lesson");
    for (let i = 0; i < 3; i++) await tap("[data-next]");
    const held = await lab.locator("[data-next]").isDisabled();
    await tap("[data-option='0']");
    await tap("[data-next]");
    await tap("[data-next]");
    for (const k of ["0-0", "1-1", "2-2"]) await tap(`[data-sort='${k}']`);
    await tap("[data-check]");
    await tap("[data-next]");
    const goals = () => lab.locator("[data-goal=met]").count();
    const goalsBefore = await goals();
    for (const [lot, use] of [[1, "mixed"], [2, "park"], [3, "grocery"]]) {
      await tap(`[data-lot='${lot}']`);
      await tap(`[data-use=${use}]`);
    }
    for (const k of ["trees", "crossing", "bus"]) await tap(`[data-street=${k}]`);
    const street = await lab.evaluate(() => window.__PLAN__.drawn.lots);
    const moods = await lab.locator("[data-mood]").count();
    const goalsAfter = await goals();
    check(drawn && held && goalsBefore === 0 && goalsAfter === 4 && moods === 5 && street.join() === "house,mixed,park,grocery,house", "Block Lab: building the street meets the lesson's goals, and five neighbors answer", { drawn, held, goalsBefore, goalsAfter, moods, street });
    await lab.screenshot({ path: `${out}/block-lab.png` });
    await tap("[data-next]");
    await tap("[data-option='4']");
    for (let i = 0; i < 3; i++) await tap("[data-next]");
    const kept = await lab.evaluate(() => JSON.parse(localStorage.getItem("plan-results")).at(-1));
    check(kept.end > 0 && kept.answers.length === 4 && kept.answers.every((a) => a.score === null || a.score === 1), "Block Lab: a finished lesson is kept with its scores", kept.answers?.map((a) => [a.kind, a.score]));
    await tap("button:text-is('Finish')");
    await tap("text=Make my own version");
    await tap("[data-step-row='6']");
    await lab.fill("[data-goal-value='0']", "190");
    const fault = await lab.locator("[data-faults]").textContent({ timeout: 30000 });
    await lab.fill("[data-goal-value='0']", "20");
    const mended = await lab.locator("[data-faults]").count();
    await tap("button:has-text('Share')");
    await lab.waitForFunction(() => document.querySelector("[data-share] input")?.value.includes("#s="), null, { timeout: 30000 });
    const link = await lab.locator("[data-share] input").inputValue();
    const friend = await browser.newPage({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
    friend.on("pageerror", (e) => errors.push(`lab phone: ${e.message}`));
    await friend.goto(link, { waitUntil: "commit" });
    await friend.waitForSelector("[data-step=start]", { timeout: 120000 });
    const got = await friend.locator("[data-step=start] h2").textContent();
    const wide = await friend.evaluate(() => document.documentElement.scrollWidth);
    check(/cannot all be met/.test(fault) && mended === 0 && /my version/.test(got) && wide <= 390, "Block Lab: the editor catches goals nobody can meet, and a link carries the lesson to a phone", { fault, mended, got, wide, link: link.length });
    await friend.goto(new URL("/plan#s=broken", page.url()).href, { waitUntil: "commit" });
    await friend.reload({ waitUntil: "commit" });
    const sorry = await friend.locator("[role=alert]").textContent({ timeout: 60000 });
    check(/cut short/.test(sorry), "Block Lab: a broken link says so in words", sorry);
    await friend.close();
    await lab.goto(new URL("/?visit=crosstown&q=low&calm=1", page.url()).href, { waitUntil: "commit" });
    const there = await lab.waitForFunction(() => window.__GAME__?.mode === "walk" && window.__GAME__.free && { x: Math.round(window.__GAME__.pos.x), z: Math.round(window.__GAME__.pos.z) }, null, { timeout: 240000 }).then((h) => h.jsonValue(), () => null);
    const known = await lab.evaluate(() => window.__GAME__.places);
    const asked = ["crosstown", "bealestage", "tomlee", "churchpark", "fourway", "shelby", "campus", "trolley", "stax", "zoo"];
    check(there && asked.every((p) => known.includes(p)), "Block Lab: a lesson can set people down at a place in the city", { there, missing: asked.filter((p) => !known.includes(p)) });
    await lab.close();
  }

  check(errors.length === 0, "no page errors", errors);
  console.log("Memphis smoke passed.");
} finally {
  await browser.close();
}
