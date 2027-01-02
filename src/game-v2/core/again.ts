const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Gets a part of the game that has to come down the line, and does not give up at the first
 * dropped connection. If it still will not come, the page itself may be from before the last
 * update: it is fetched fresh, once.
 */
export async function again<T>(get: () => Promise<T>): Promise<T> {
  for (const ms of [800, 2500]) {
    try {
      return await get();
    } catch {
      await wait(ms);
    }
  }
  try {
    return await get();
  } catch (e) {
    const key = "sack-v2-refetched";
    let had = true;
    try {
      had = Date.now() - Number(sessionStorage.getItem(key) ?? 0) < 6e4;
      sessionStorage.setItem(key, String(Date.now()));
    } catch {
      /* nowhere to note it: do not go round in circles */
    }
    if (had) throw e;
    window.location.reload();
    return new Promise<T>(() => {});
  }
}
