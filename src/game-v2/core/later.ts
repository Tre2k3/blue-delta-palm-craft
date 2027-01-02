/**
 * Things worth having soon but not worth waiting for: pictures for rooms nobody is in yet, the
 * other poses of people across town. They wait until the city is up, then go a few at a time.
 */
const line: (() => void)[] = [];
let open = false;
let turn: ReturnType<typeof setInterval> | undefined;

function serve() {
  for (let i = 0; i < 6; i++) line.shift()?.();
  if (line.length) return;
  clearInterval(turn);
  turn = undefined;
}

export function later(job: () => void) {
  line.push(job);
  if (open && turn === undefined) turn = setInterval(serve, 90);
}

/** Is the city up yet? */
export const cityUp = () => open;

/** The city is up: start on what was put off. */
export function letLater() {
  open = true;
  if (line.length && turn === undefined) turn = setInterval(serve, 90);
}
