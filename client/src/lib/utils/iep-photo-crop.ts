import { LIMITS } from "#lib/constants/limits.ts";

// Choosing which part of a photo stays, before it is sent. Every photo is kept 4:3; the part that stays is the view of a frame of that shape
// over the photo: how close (zoom, 1 being the whole of the photo that fits the shape) and where (the middle of the frame, in the pixels of
// the photo). The server keeps the 4:3 and the least size; this keeps the view from asking for less than that.

export type PhotoSize = { width: number; height: number };
export type PhotoRect = { x: number; y: number; width: number; height: number };
export type CropView = { zoom: number; cx: number; cy: number };

const RATIO = LIMITS.IEP_PHOTO_WIDTH / LIMITS.IEP_PHOTO_HEIGHT;
export const MAX_ZOOM = 4;
export const ZOOM_STEP = 0.25;

// The biggest part of the photo of that shape: the whole of it at zoom 1.
export function baseRect(natural: PhotoSize): PhotoSize {
  return natural.width / natural.height >= RATIO ? { width: natural.height * RATIO, height: natural.height } : { width: natural.width, height: natural.width / RATIO };
}

// How close the view may come: until the part that stays is as small as the least size, or the cap, whichever is first. A photo that just
// has the least size cannot be come closer to at all.
export function maxZoom(natural: PhotoSize): number {
  return Math.max(1, Math.min(MAX_ZOOM, baseRect(natural).width / LIMITS.IEP_PHOTO_MIN_WIDTH));
}

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

// The view in the middle of the photo, whole.
export const initialView = (natural: PhotoSize): CropView => ({ zoom: 1, cx: natural.width / 2, cy: natural.height / 2 });

export const isInitialView = (natural: PhotoSize, view: CropView): boolean => view.zoom === 1 && Math.abs(view.cx - natural.width / 2) < 0.5 && Math.abs(view.cy - natural.height / 2) < 0.5;

// A view kept inside what the photo allows: the zoom within its range, and the frame never past an edge of the photo.
export function clampView(natural: PhotoSize, view: CropView): CropView {
  const zoom = clamp(view.zoom, 1, maxZoom(natural));
  const base = baseRect(natural);
  const halfWidth = base.width / zoom / 2;
  const halfHeight = base.height / zoom / 2;
  return { zoom, cx: clamp(view.cx, halfWidth, natural.width - halfWidth), cy: clamp(view.cy, halfHeight, natural.height - halfHeight) };
}

// The part of the photo that stays, in its own pixels.
export function cropRect(natural: PhotoSize, view: CropView): PhotoRect {
  const fixed = clampView(natural, view);
  const base = baseRect(natural);
  const width = base.width / fixed.zoom;
  const height = base.height / fixed.zoom;
  return { x: fixed.cx - width / 2, y: fixed.cy - height / 2, width, height };
}

// The size every photo is saved at, whatever part of it stays: a part that is smaller is drawn up to it.
export const cropOutputSize = (): PhotoSize => ({ width: LIMITS.IEP_PHOTO_WIDTH, height: LIMITS.IEP_PHOTO_HEIGHT });

// A move of the view by pixels of the frame on screen, which is `frameWidth` wide: the photo follows the pointer.
export function panView(natural: PhotoSize, view: CropView, move: { dx: number; dy: number }, frameWidth: number): CropView {
  if (frameWidth <= 0) return view;
  const rect = cropRect(natural, view);
  const perPixel = rect.width / frameWidth;
  return clampView(natural, { ...view, cx: view.cx - move.dx * perPixel, cy: view.cy - move.dy * perPixel });
}

// A change of zoom that keeps the middle of the frame where it is.
export const zoomView = (natural: PhotoSize, view: CropView, zoom: number): CropView => clampView(natural, { ...view, zoom });

// Where the photo sits in the frame, in percent of the frame, so it needs no measuring.
export function frameStyle(natural: PhotoSize, view: CropView): { left: number; top: number; width: number; height: number } {
  const rect = cropRect(natural, view);
  return { left: 0 - (rect.x / rect.width) * 100, top: 0 - (rect.y / rect.height) * 100, width: (natural.width / rect.width) * 100, height: (natural.height / rect.height) * 100 };
}

// "1600 x 1200 px", what is saved: the same for every photo.
export const outputLabel = (): string => {
  const size = cropOutputSize();
  return `${size.width} x ${size.height} px`;
};

// "965 x 724 px", how much of the photo the part that stays is cut from.
export const cutLabel = (rect: PhotoRect): string => `${Math.round(rect.width)} x ${Math.round(rect.height)} px`;

// The part that stays, drawn at the size every photo is saved at, as a JPEG file named like the photo. Null where the browser cannot draw it (the photo
// is then sent as it is, and the server keeps the middle of it).
export async function renderCrop(file: File, rect: PhotoRect): Promise<File | null> {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return null;
  const size = cropOutputSize();
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return null;
    }
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, rect.x, rect.y, rect.width, rect.height, 0, 0, size.width, size.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
    return blob ? new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" }) : null;
  } catch {
    return null;
  }
}
