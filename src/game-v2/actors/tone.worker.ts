import { balancePixels, poseGain } from "./poseTone";

const post = self.postMessage.bind(self) as (message: unknown, transfer?: Transferable[]) => void;

self.onmessage = async (e: MessageEvent<{ url: string; from: string }>) => {
  const { url, from } = e.data;
  try {
    const got = await fetch(from);
    if (!got.ok) throw new Error(String(got.status));
    const bitmap = await createImageBitmap(await got.blob());
    const { width, height } = bitmap;
    const g = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true })!;
    g.drawImage(bitmap, 0, 0);
    bitmap.close();
    const { data } = g.getImageData(0, 0, width, height);
    balancePixels(data, poseGain(url), poseGain(url, true));
    post({ url, data, width, height }, [data.buffer]);
  } catch {
    post({ url, width: 0, height: 0 });
  }
};
