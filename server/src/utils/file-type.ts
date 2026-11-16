import { IepAttachmentType } from "../generated/prisma/client";

const starts = (bytes: Uint8Array, signature: readonly number[], at = 0) => signature.every((value, index) => bytes[at + index] === value);

const ASCII = (text: string) => [...text].map((char) => char.charCodeAt(0));

// What a file is, by its first bytes. The name and the type the sender gave are not believed.
export function sniffAttachmentType(bytes: Uint8Array): IepAttachmentType | null {
  if (starts(bytes, [0xff, 0xd8, 0xff])) return IepAttachmentType.JPEG;
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return IepAttachmentType.PNG;
  if (starts(bytes, ASCII("RIFF")) && starts(bytes, ASCII("WEBP"), 8)) return IepAttachmentType.WEBP;
  if (starts(bytes, ASCII("%PDF-"))) return IepAttachmentType.PDF;
  return null;
}

export const MEDIA_TYPE: Record<IepAttachmentType, string> = {
  [IepAttachmentType.JPEG]: "image/jpeg",
  [IepAttachmentType.PNG]: "image/png",
  [IepAttachmentType.WEBP]: "image/webp",
  [IepAttachmentType.PDF]: "application/pdf",
};
