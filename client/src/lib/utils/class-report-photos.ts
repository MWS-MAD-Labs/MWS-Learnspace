import { ClassReportText } from "#lib/constants/class-report.ts";
import { IepEvidenceText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { ReportPhoto } from "#lib/validation/class-report.ts";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

// How much of the room of a student is used: "1 of 7 photos".
export const photoSlotsLabel = (count: number): string => `${count} of ${LIMITS.REPORT_PHOTOS_MAX} photos`;
export const photoSlotsLeft = (count: number): number => Math.max(0, LIMITS.REPORT_PHOTOS_MAX - count);

// Why a file cannot be added, or null when it can. The same limits as the server, which has the last word.
export function reportPhotoIssue(file: Pick<File, "size" | "type">, alreadyAdded: number): string | null {
  if (alreadyAdded >= LIMITS.REPORT_PHOTOS_MAX) return ClassReportText.PHOTO_COUNT_ERROR;
  if (file.size === 0) return IepEvidenceText.ATTACH_EMPTY_ERROR;
  if (file.size > LIMITS.IEP_ATTACHMENT_BYTES_MAX) return IepEvidenceText.ATTACH_SIZE_ERROR;
  if (!TYPES.includes(file.type)) return IepEvidenceText.ATTACH_TYPE_ERROR;
  return null;
}

// The photos in the order the sheet shows them: the main one first, then as the server gave them.
export const orderedPhotos = (photos: readonly ReportPhoto[]): ReportPhoto[] => [...photos].sort((a, b) => Number(b.is_main) - Number(a.is_main));
