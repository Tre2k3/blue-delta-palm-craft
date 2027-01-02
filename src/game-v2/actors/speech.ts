import * as THREE from "three";

/** What somebody on the street is saying, in a bubble over their head. A few, passed round. */
export class Speech {
  readonly group = new THREE.Group();
  private bubbles: { sprite: THREE.Sprite; canvas: HTMLCanvasElement; map: THREE.CanvasTexture; text: string; used: boolean }[] = [];

  constructor(count = 4) {
    for (let i = 0; i < count; i++) {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 232;
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
      sprite.center.set(0.5, 0);
      sprite.scale.set(2.5, (2.5 * 232) / 640, 1);
      sprite.renderOrder = 6;
      sprite.visible = false;
      this.group.add(sprite);
      this.bubbles.push({ sprite, canvas, map, text: "", used: false });
    }
  }

  /** Start of a frame: every bubble is free until somebody speaks. */
  begin() {
    for (const b of this.bubbles) b.used = false;
  }

  /** `text` over a point, this frame. The bubble already holding these words is used if there is one. */
  show(text: string, x: number, y: number, z: number) {
    const b = this.bubbles.find((q) => !q.used && q.text === text) ?? this.bubbles.find((q) => !q.used);
    if (!b) return;
    b.used = true;
    if (b.text !== text) this.write(b, text);
    b.sprite.position.set(x, y, z);
  }

  end() {
    for (const b of this.bubbles) b.sprite.visible = b.used;
  }

  /** What can be read over the street this frame, for the tests. */
  reading() {
    return this.bubbles.filter((b) => b.used).map((b) => b.text);
  }

  private write(b: (typeof this.bubbles)[number], text: string) {
    b.text = text;
    const g = b.canvas.getContext("2d")!;
    const W = b.canvas.width;
    const H = b.canvas.height;
    g.clearRect(0, 0, W, H);
    g.font = '700 38px "DM Sans", system-ui, sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    const lines = [""];
    for (const word of text.split(" ")) {
      const at = lines.length - 1;
      const next = lines[at] ? `${lines[at]} ${word}` : word;
      if (g.measureText(next).width > W - 80 && lines[at]) lines.push(word);
      else lines[at] = next;
    }
    const wide = Math.max(...lines.map((l) => g.measureText(l).width)) + 56;
    const tall = lines.length * 45 + 30;
    const top = H - 28 - tall;
    g.fillStyle = "#ffffff";
    g.strokeStyle = "#15131a";
    g.lineWidth = 7;
    g.lineJoin = "round";
    g.beginPath();
    g.roundRect((W - wide) / 2, top, wide, tall, 30);
    g.stroke();
    g.fill();
    g.beginPath();
    g.moveTo(W / 2 - 16, H - 31);
    g.lineTo(W / 2, H - 5);
    g.lineTo(W / 2 + 16, H - 31);
    g.stroke();
    g.fill();
    g.fillRect(W / 2 - 19, H - 42, 38, 12);
    g.fillStyle = "#15131a";
    lines.forEach((l, i) => g.fillText(l, W / 2, top + 38 + i * 45));
    b.map.needsUpdate = true;
  }
}
