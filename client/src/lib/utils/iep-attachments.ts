import { IepEvidenceText } from "#lib/constants/copy.ts";
import { IepAttachmentType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// What the picker offers: the types the server accepts. The server tells a file by its bytes; this only spares a wasted upload.
export const ATTACHMENT_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

const BY_MIME: Record<string, IepAttachmentType> = {
  "image/jpeg": IepAttachmentType.JPEG,
  "image/png": IepAttachmentType.PNG,
  "image/webp": IepAttachmentType.WEBP,
  "application/pdf": IepAttachmentType.PDF,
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

// Why a file cannot be added, or null when it can. The same limits as the server, which has the last word.
export function attachmentIssue(file: Pick<File, "size" | "type">, alreadyAdded: number): IepEvidenceText | null {
  if (alreadyAdded >= LIMITS.IEP_ATTACHMENTS_MAX) return IepEvidenceText.ATTACH_COUNT_ERROR;
  if (file.size === 0) return IepEvidenceText.ATTACH_EMPTY_ERROR;
  if (file.size > LIMITS.IEP_ATTACHMENT_BYTES_MAX) return IepEvidenceText.ATTACH_SIZE_ERROR;
  if (!(file.type in BY_MIME)) return IepEvidenceText.ATTACH_TYPE_ERROR;
  return null;
}
