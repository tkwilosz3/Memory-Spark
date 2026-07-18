export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Geometry for rendering a source image inside a box without cropping
 * (aspect-preserving "contain", centered). Pure — the canvas wrapper below
 * stays thin so this math carries the tests.
 */
export function containRect(srcW: number, srcH: number, boxW: number, boxH: number): Rect {
  if (srcW <= 0 || srcH <= 0 || boxW <= 0 || boxH <= 0) {
    return { x: 0, y: 0, width: Math.max(0, boxW), height: Math.max(0, boxH) };
  }
  const scale = Math.min(boxW / srcW, boxH / srcH);
  const width = srcW * scale;
  const height = srcH * scale;
  return { x: (boxW - width) / 2, y: (boxH - height) / 2, width, height };
}

/**
 * Letterbox an image onto a warm square canvas so quadrant-based games
 * (picture puzzle) never crop a face out of a portrait photo. Falls back to
 * the original URL on any failure — never an error in front of the patient.
 */
export async function normalizeSquare(url: string, size = 800): Promise<string> {
  if (typeof document === "undefined" || !url) return url;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      // Future workstreams may serve relay media from another origin; avoid
      // canvas tainting. Local blob:/data: URLs must not set crossOrigin.
      if (!url.startsWith("data:") && !url.startsWith("blob:")) {
        i.crossOrigin = "anonymous";
      }
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return url;
    ctx.fillStyle = "#fef3c7"; // amber-100, the app's warm placeholder tone
    ctx.fillRect(0, 0, size, size);
    const r = containRect(img.naturalWidth, img.naturalHeight, size, size);
    ctx.drawImage(img, r.x, r.y, r.width, r.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } catch {
    return url;
  }
}
