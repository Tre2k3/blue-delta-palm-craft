#!/usr/bin/env node
import { createReadStream, existsSync } from "node:fs";
import { copyFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(process.cwd());
const staticDir = resolve(root, ".vercel/output/static");
const entry = resolve(root, ".vercel/output/functions/__server.func/index.mjs");
const host = "0.0.0.0";
const port = Number(process.env.PORT || 8080);

const MIME = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

// With no hosted database (CI, a local check) the server falls back to its embedded one, and
// the build leaves that library's data files behind. Put them beside it, so signing in and
// saved progress can be tested against the production build. The live site has a real database
// and never loads any of this.
if (!process.env.DATABASE_URL) {
  const libs = resolve(root, ".vercel/output/functions/__server.func/_libs");
  const dist = resolve(root, "node_modules/@electric-sql/pglite/dist");
  if (existsSync(libs) && existsSync(dist)) {
    for (const name of ["pglite.data", "pglite.wasm", "initdb.wasm"]) {
      const from = join(dist, name);
      const to = join(libs, name);
      if (existsSync(from) && !existsSync(to)) await copyFile(from, to);
    }
  }
  // Who may read the requests businesses send, for the checks only: an account the checks make.
  process.env.PARTNER_OWNERS ??= "owner-smoke@example.com";
  // Requests are emailed through a relay on the live site. The checks get a stand-in on this
  // server (below): it keeps what it is sent and emails nobody.
  process.env.PARTNER_RELAY_URL ??= "/__relay";
}
// What the stand-in relay has been sent.
const relayed = [];

const nitro = await import(pathToFileURL(entry).href);
const fetchHandler = nitro.default?.fetch?.bind(nitro.default);
if (typeof fetchHandler !== "function") {
  throw new Error("Production server entry does not export fetch()");
}

function fileFromUrl(urlPath) {
  const pathname = decodeURIComponent((urlPath || "/").split("?")[0] || "/");
  const full = normalize(join(staticDir, pathname));
  if (full !== staticDir && !full.startsWith(`${staticDir}/`)) return null;
  return full;
}

// Requests the server is still answering. One that takes far too long is written to the log, so a
// check that times out waiting on the server says which request it was waiting on.
const open = new Map();
let opened = 0;
setInterval(() => {
  const now = Date.now();
  for (const r of open.values())
    if (!r.told && now - r.t > 15000) {
      r.told = true;
      console.log(`still answering after ${Math.round((now - r.t) / 1000)}s: ${r.what} (${open.size} open)`);
    }
}, 5000).unref();

const server = createServer(async (req, res) => {
  const id = ++opened;
  const began = Date.now();
  const what = `${req.method} ${(req.url || "/").slice(0, 120)}`;
  res.on("close", () => {
    const r = open.get(id);
    open.delete(id);
    if (r?.told || Date.now() - began > 5000) console.log(`answered after ${Math.round((Date.now() - began) / 1000)}s: ${what}`);
  });
  try {
    // The stand-in relay: takes a request as the real one does, and answers the way the real one
    // answers. A name with "Unconfirmed" in it gets the answer an owner who has not confirmed
    // their address yet gets, so the checks can see what the sender is shown then.
    if ((req.url || "/").split("?")[0] === "/__relay" && process.env.PARTNER_RELAY_URL === "/__relay") {
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      if (req.method === "POST") {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        let sent = null;
        try {
          sent = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch {
          /* not a request */
        }
        if (!sent || typeof sent !== "object") {
          res.statusCode = 400;
          res.end(JSON.stringify({ success: "false", message: "Not a form." }));
          return;
        }
        relayed.push(sent);
        if (relayed.length > 50) relayed.shift();
        const waiting = /Unconfirmed/.test(String(sent.Name ?? ""));
        res.end(JSON.stringify(waiting ? { success: "false", message: "This form needs Activation." } : { success: "true", message: "The form was submitted successfully." }));
        return;
      }
      res.end(JSON.stringify(relayed));
      return;
    }
    const filePath = fileFromUrl(req.url || "/");
    if (filePath) {
      try {
        const info = await stat(filePath);
        if (info.isFile()) {
          res.statusCode = 200;
          res.setHeader("content-type", MIME[extname(filePath).toLowerCase()] || "application/octet-stream");
          createReadStream(filePath).pipe(res);
          return;
        }
      } catch {
        /* fall through to SSR */
      }
    }

    open.set(id, { t: began, what, told: false });
    const hostHdr = req.headers.host || `127.0.0.1:${port}`;
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (value == null) continue;
      if (Array.isArray(value)) for (const item of value) headers.append(key, item);
      else headers.set(key, value);
    }
    // A POST carries a body; pass it on as it came.
    const method = req.method || "GET";
    let body;
    if (method !== "GET" && method !== "HEAD") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      if (chunks.length) body = Buffer.concat(chunks);
    }
    const request = new Request(`http://${hostHdr}${req.url || "/"}`, { method, headers, body });
    const response = await fetchHandler(request);
    res.statusCode = response.status;
    response.headers.forEach((value, key) => {
      const name = key.toLowerCase();
      if (name === "transfer-encoding" || name === "set-cookie") return;
      res.setHeader(key, value);
    });
    // Signing in sets more than one cookie. Each is its own header; set one at a time, only the last got through.
    const cookies = response.headers.getSetCookie?.() ?? [];
    if (cookies.length) res.setHeader("set-cookie", cookies);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (err) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("content-type", "text/plain; charset=utf-8");
    }
    res.end(String(err?.stack || err));
  }
});

server.listen(port, host, () => {
  console.log(`Production preview listening on http://${host}:${port}`);
});
