import sharp from "sharp";
import { mediaStorage } from "../lib/media-storage";
import { prismaClient } from "../lib/prisma";
import type { GuardianCopy } from "../model/iep-report-model";
import { guardianReportFileName, renderGuardianPdf } from "../utils/guardian-report-pdf";
import { sheetPhotos } from "../utils/iep-report-sheet";

// The photos of a report, as JPEG for the PDF (it has no WebP) at the size the sheet shows them. A photo gone from the storage is left out.
async function pdfPhotos(copy: GuardianCopy): Promise<Map<string, Uint8Array>> {
  const photos = new Map<string, Uint8Array>();
  for (const photo of sheetPhotos(copy.snapshot)) {
    const row = await prismaClient.iepAttachment.findUnique({ where: { id: photo.attachment_id }, select: { storage_key: true } });
    const bytes = row ? await mediaStorage.get(row.storage_key) : null;
    if (bytes) photos.set(photo.attachment_id, new Uint8Array(await sharp(bytes).resize({ width: 800, withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer()));
  }
  return photos;
}

// The download that goes out for a copy: only a file to keep, never shown in a page, and kept by no cache.
export async function guardianPdfResponse(copy: GuardianCopy): Promise<{ bytes: Uint8Array; headers: Record<string, string> }> {
  const name = guardianReportFileName(copy);
  return {
    bytes: await renderGuardianPdf(copy, await pdfPhotos(copy)),
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  };
}
