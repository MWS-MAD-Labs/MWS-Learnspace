import { IepEvidenceText } from "#lib/constants/copy.ts";
import { IepAttachmentType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// What the picker offers: the types the server accepts. The server tells a file by its bytes; this only spares a wasted upload.
export const ATTACHMENT_ACCEPT = "image/jpeg,image/png,image/webp";

const BY_MIME: Record<string, IepAttachmentType> = {
  "image/jpeg": IepAttachmentType.JPEG,
  "image/png": IepAttachmentType.PNG,
  "image/webp": IepAttachmentType.WEBP,
};

export const ATTACHMENT_TYPE_LABEL: Record<IepAttachmentType, string> = {
  [IepAttachmentType.JPEG]: "JPEG",
  [IepAttachmentType.PNG]: "PNG",
  [IepAttachmentType.WEBP]: "WebP",
  [IepAttachmentType.PDF]: "PDF",
};

const KB = 1024;
const MB = KB * KB;

// "812 KB", "1.4 MB".
export function formatFileSize(bytes: number): string {
  if (bytes >= MB) return `${(bytes / MB).toFixed(1).replace(/\.0$/, "")} MB`;
  return `${Math.max(1, Math.round(bytes / KB))} KB`;
}

const IMAGE_TYPES: readonly IepAttachmentType[] = [IepAttachmentType.JPEG, IepAttachmentType.PNG, IepAttachmentType.WEBP];

// A photo can be shown small; a PDF gets an icon.
export const isImageType = (type: IepAttachmentType): boolean => IMAGE_TYPES.includes(type);
export const isImageFile = (file: Pick<File, "type">): boolean => file.type.startsWith("image/");

// How much of the room of the week is used: "1 of 6 photos".
export const slotsLabel = (count: number): string => `${count} of ${LIMITS.IEP_ATTACHMENTS_MAX} photos`;
export const remainingSlots = (count: number): number => Math.max(0, LIMITS.IEP_ATTACHMENTS_MAX - count);

// Why a file cannot be added, or null when it can. The same limits as the server, which has the last word.
export function attachmentIssue(file: Pick<File, "size" | "type">, alreadyAdded: number): IepEvidenceText | null {
  if (alreadyAdded >= LIMITS.IEP_ATTACHMENTS_MAX) return IepEvidenceText.ATTACH_COUNT_ERROR;
  if (file.size === 0) return IepEvidenceText.ATTACH_EMPTY_ERROR;
  if (file.size > LIMITS.IEP_ATTACHMENT_BYTES_MAX) return IepEvidenceText.ATTACH_SIZE_ERROR;
  if (!(file.type in BY_MIME)) return IepEvidenceText.ATTACH_TYPE_ERROR;
  return null;
}

// The size of a picture in pixels, read in the browser before it is sent; null when it cannot be read here (the server has the last word).
export async function imageSize(file: Blob): Promise<{ width: number; height: number } | null> {
  if (typeof createImageBitmap !== "function") return null;
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

export const photoTooSmall = (size: { width: number; height: number }): boolean => size.width < LIMITS.IEP_PHOTO_MIN_WIDTH || size.height < LIMITS.IEP_PHOTO_MIN_HEIGHT;
