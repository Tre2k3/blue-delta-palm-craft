import * as THREE from "three";

const COLOR = /(?:rgba?|hsla?|oklch|oklab|color)\([^()]*\)|#[0-9a-f]{3,8}/gi;
const clear = (c: string) => !c || c === "transparent" || /[,/]\s*0\)$/.test(c);

/**
 * The game's own screens, on a board he can see and point at in a headset. A headset shows no web
 * page, so what is on the page is read off it (boxes, words, pictures, where each one sits) and
 * drawn again on a canvas. Pressing the board presses whatever is at that place on the page, so
 * every menu there is, and every one still to come, works without being built twice.
 */
export class PageBoard {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private canvas = document.createElement("canvas");
  private tex: THREE.CanvasTexture;
  private watch: MutationObserver;
  private dirty = true;
  private wait = 0;
  private icons = new Map<string, HTMLImageElement>();
  /** Page pixels to canvas pixels. */
  private k = 1;
  w = 1;
  h = 1;

  constructor(private root: HTMLElement) {
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.generateMipmaps = false;
    this.tex.minFilter = THREE.LinearFilter;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, premultipliedAlpha: false }),
    );
    this.mesh.renderOrder = 998;
    this.mesh.frustumCulled = false;
    this.watch = new MutationObserver(() => (this.dirty = true));
    this.watch.observe(root, { subtree: true, childList: true, characterData: true, attributes: true });
  }

  /** A few times a second, and only when something on the page has changed. */
  update(dt: number, busy: boolean) {
    this.wait -= dt;
    if (this.wait > 0 || !this.dirty) return;
    this.wait = busy ? 0.12 : 0.25;
    this.dirty = false;
    this.draw();
  }

  redraw() {
    this.dirty = true;
    this.wait = 0;
  }

  private draw() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const k = Math.min(2, 1500 / Math.max(W, H));
    const cw = Math.round(W * k);
    const ch = Math.round(H * k);
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
      // A canvas of a new size needs a new place on the card.
      this.tex.dispose();
    }
    this.k = k;
    this.w = W;
    this.h = H;
    const c = this.canvas.getContext("2d")!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cw, ch);
    c.setTransform(k, 0, 0, k, 0, 0);
    this.element(c, this.root, 1);
    this.tex.needsUpdate = true;
  }

  private element(c: CanvasRenderingContext2D, el: Element, alpha: number) {
    if ((el as HTMLElement).dataset?.xr === "hide") return;
    const s = getComputedStyle(el);
    if (s.display === "none") return;
    const a = alpha * Number(s.opacity || 1);
    if (a < 0.02) return;
    const seen = s.visibility !== "hidden";
    const r = el.getBoundingClientRect();
    const clips = s.overflowX !== "visible" || s.overflowY !== "visible";
    if (clips && (r.bottom < 0 || r.top > this.h || r.width < 1)) return;
    c.save();
    c.globalAlpha = a;
    const round = Math.min(parseFloat(s.borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
    const box = () => {
      c.beginPath();
      c.roundRect(r.left, r.top, r.width, r.height, round);
    };
    if (seen && r.width > 0 && r.height > 0) {
      if (!clear(s.backgroundColor)) {
        box();
        c.fillStyle = s.backgroundColor;
        c.fill();
      }
      if (s.backgroundImage.includes("gradient")) {
        const stops = s.backgroundImage.match(COLOR) ?? [];
        if (stops.length) {
          const g = /90deg|to right/.test(s.backgroundImage) ? c.createLinearGradient(r.left, 0, r.right, 0) : c.createLinearGradient(0, r.top, 0, r.bottom);
          stops.forEach((q, i) => g.addColorStop(stops.length > 1 ? i / (stops.length - 1) : 0, q));
          box();
          c.fillStyle = g;
          c.fill();
        }
      }
      const line = parseFloat(s.borderTopWidth);
      if (line > 0 && s.borderTopStyle !== "none" && !clear(s.borderTopColor)) {
        c.beginPath();
        c.roundRect(r.left + line / 2, r.top + line / 2, r.width - line, r.height - line, round);
        c.strokeStyle = s.borderTopColor;
        c.lineWidth = line;
        c.stroke();
      }
      if (el instanceof HTMLImageElement || el instanceof HTMLCanvasElement) this.picture(c, el, r, s.objectFit);
      else if (el instanceof SVGSVGElement) this.icon(c, el, r, s.color);
    }
    if (clips) {
      box();
      c.clip();
    }
    if (!(el instanceof SVGSVGElement))
      for (const n of el.childNodes) {
        if (n instanceof Element) this.element(c, n, a);
        else if (seen && n.nodeType === Node.TEXT_NODE && n.nodeValue?.trim()) this.words(c, n as Text, s);
      }
    c.restore();
  }

  private picture(c: CanvasRenderingContext2D, el: HTMLImageElement | HTMLCanvasElement, r: DOMRect, fit: string) {
    const iw = el instanceof HTMLImageElement ? el.naturalWidth : el.width;
    const ih = el instanceof HTMLImageElement ? el.naturalHeight : el.height;
    if (!iw || !ih) return;
    const k = fit === "contain" ? Math.min(r.width / iw, r.height / ih) : fit === "cover" ? Math.max(r.width / iw, r.height / ih) : 0;
    const w = k ? iw * k : r.width;
    const h = k ? ih * k : r.height;
    c.save();
    c.beginPath();
    c.rect(r.left, r.top, r.width, r.height);
    c.clip();
    try {
      c.drawImage(el, r.left + (r.width - w) / 2, r.top + (fit === "cover" ? 0 : (r.height - h) / 2), w, h);
    } catch {
      /* not loaded, or broken */
    }
    c.restore();
  }

  private icon(c: CanvasRenderingContext2D, el: SVGSVGElement, r: DOMRect, color: string) {
    const text = new XMLSerializer().serializeToString(el).replace(/currentColor/g, color);
    let img = this.icons.get(text);
    if (!img) {
      img = new Image();
      img.onload = () => this.redraw();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
      this.icons.set(text, img);
    }
    if (img.complete && img.naturalWidth) c.drawImage(img, r.left, r.top, r.width, r.height);
  }

  /** Words where the page has them, line by line. */
  private words(c: CanvasRenderingContext2D, n: Text, s: CSSStyleDeclaration) {
    const range = document.createRange();
    const text = n.nodeValue!;
    c.font = `${s.fontStyle === "italic" ? "italic " : ""}${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    c.letterSpacing = s.letterSpacing === "normal" ? "0px" : s.letterSpacing;
    c.fillStyle = s.color;
    c.textBaseline = "alphabetic";
    const cased = (t: string) => (s.textTransform === "uppercase" ? t.toUpperCase() : s.textTransform === "lowercase" ? t.toLowerCase() : t);
    let line = "";
    let left = 0;
    let top = 0;
    let tall = 0;
    const put = () => {
      if (!line || top > this.h || top + tall < 0) return;
      const m = c.measureText("Mg");
      const up = m.fontBoundingBoxAscent;
      const down = m.fontBoundingBoxDescent;
      c.fillText(line, left, top + (tall - up - down) / 2 + up);
    };
    for (const m of text.matchAll(/\S+/g)) {
      range.setStart(n, m.index);
      range.setEnd(n, m.index + m[0].length);
      const r = range.getBoundingClientRect();
      if (!r.width) continue;
      if (line && Math.abs(r.top - top) < 2) line += ` ${cased(m[0])}`;
      else {
        put();
        line = cased(m[0]);
        left = r.left;
        top = r.top;
        tall = r.height;
      }
    }
    put();
  }

  /** What is on the page behind a place on the board (`u`, `v` from the bottom left). */
  at(u: number, v: number) {
    const x = u * window.innerWidth;
    const y = (1 - v) * window.innerHeight;
    // Whatever the device has laid over the page is not the page.
    const el = document.elementsFromPoint(x, y).find((e) => this.root.contains(e) && !(e instanceof HTMLCanvasElement && e.dataset.engine)) ?? null;
    return { el, hot: el?.closest<HTMLElement>("button:not(:disabled), a[href], input, select, [role=button]") ?? null, x, y };
  }

  press(u: number, v: number) {
    const { hot, x, y } = this.at(u, v);
    if (!hot || hot instanceof HTMLAnchorElement) return false;
    const o = { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 77, pointerType: "touch", button: 0 };
    hot.dispatchEvent(new PointerEvent("pointerdown", { ...o, buttons: 1 }));
    hot.dispatchEvent(new PointerEvent("pointerup", o));
    hot.click();
    this.redraw();
    return true;
  }

  /** Push the list under a place on the board up or down. */
  scroll(u: number, v: number, by: number) {
    let el: Element | null = this.at(u, v).el ?? this.root.querySelector(".sr-scroll");
    while (el && !(el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
    if (!el) return;
    el.scrollTop += by;
    this.dirty = true;
  }

  dispose() {
    this.watch.disconnect();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.tex.dispose();
  }
}
