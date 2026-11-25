import sharp from "sharp";
import { LIMITS } from "../constants/limits";

export class PhotoError extends Error {
  constructor(readonly reason: "UNREADABLE" | "TOO_SMALL") {
    super(reason);
  }
}

// Every photo of the evidence ends up the same: 1600 x 1200 (4:3), WebP. The picture is turned the right way up (EXIF), cut from the middle to
// fit, and never stretched, so the photos sit alike on a page of a report. One smaller than the least size is refused rather than blown up.
export async function processEvidencePhoto(bytes: Uint8Array): Promise<Uint8Array> {
  try {
    const image = sharp(bytes, { limitInputPixels: LIMITS.IEP_PHOTO_MAX_PIXELS }).rotate();
    const { width, height } = await sharp(await image.clone().toBuffer()).metadata();
    if (!width || !height) throw new PhotoError("UNREADABLE");
    if (width < LIMITS.IEP_PHOTO_MIN_WIDTH || height < LIMITS.IEP_PHOTO_MIN_HEIGHT) throw new PhotoError("TOO_SMALL");
    const out = await image.resize({ width: LIMITS.IEP_PHOTO_WIDTH, height: LIMITS.IEP_PHOTO_HEIGHT, fit: "cover", position: "centre", withoutEnlargement: false }).webp({ quality: 80 }).toBuffer();
    return new Uint8Array(out);
  } catch (error) {
    if (error instanceof PhotoError) throw error;
    throw new PhotoError("UNREADABLE");
  }
}
