import sharp from "sharp";
import { ClassReportCommand } from "../constants/class-report";
import { CLASS_REVIEW_KIND } from "../constants/iep-narrative";
import { ClassNarrativeStatus, type ClassReportKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { ClassNarrativeService, type NarrativeTarget } from "../service/class-narrative-service";
import { DEV_ACTORS } from "./actors";

// The steps the seeds of the class reports share: the reports of a class are written, reviewed and approved through its narrative.

export type ActorPrincipal = (id: string) => Promise<AuthPrincipal>;

// A unit with no Review Phases for this kind of report gets the SE coordinator, and for a Mid Semester or Semester one the
// principal after, who signs it off; phases set in Report Setup are kept.
export async function ensureClassPhases(classId: string, kind: ClassReportKind, principal: ActorPrincipal): Promise<void> {
  const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { unit_id: true } } } });
  const unitId = klass.grade.unit_id;
  if (!unitId) throw new Error("The class has no unit to review in");
  if ((await prismaClient.unitReviewPhase.count({ where: { unit_id: unitId, kind: CLASS_REVIEW_KIND[kind] } })) > 0) return;
  for (const [position, id] of (kind === "MONTHLY" ? ["koordinator-se"] : ["koordinator-se", "kepala-sekolah"]).entries()) {
    await prismaClient.unitReviewPhase.create({ data: { unit_id: unitId, kind: CLASS_REVIEW_KIND[kind], position, reviewers: { create: [{ user_id: (await principal(id)).user.id }] } } });
  }
}

// The photos are confirmed, which sends a narrative that is written to its reviewers. It says what is short when it stays.
export async function sendNarrative(target: NarrativeTarget, homeroom: AuthPrincipal): Promise<void> {
  const sent = await ClassNarrativeService.markPhotosDone(target, homeroom);
  if (sent.status !== ClassNarrativeStatus.EDITOR_REVIEW) throw new Error(`The narrative of ${target.key} was not sent: a part of it is not done.`);
}

// Every reviewer of each phase approves, in order. A phase held by someone who is not an actor of the dev stack cannot be approved here.
export async function approveNarrative(target: NarrativeTarget, reader: AuthPrincipal, principal: ActorPrincipal): Promise<void> {
  for (;;) {
    const current = await ClassNarrativeService.get(target, reader);
    if (current.status === ClassNarrativeStatus.APPROVED) return;
    const waiting = current.review.phases.flatMap((phase) => phase.reviewers).find((reviewer) => !reviewer.approved);
    const user = waiting && (await prismaClient.user.findUniqueOrThrow({ where: { id: waiting.id }, select: { email: true } }));
    const actor = DEV_ACTORS.find((item) => item.email === user?.email);
    if (current.status !== ClassNarrativeStatus.EDITOR_REVIEW || !actor) throw new Error(`The narrative of ${target.key} cannot be approved: it is ${current.status}${user ? `, waiting for ${user.email}` : ""}.`);
    await ClassNarrativeService.decide(target, { command: ClassReportCommand.APPROVE, comment: "", expected_version: current.version }, await principal(actor.id));
  }
}

// A picture of the size a camera gives, a colour and a label, so the photos can be told apart.
export async function labelledPhoto(label: string, hue: number): Promise<File> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="1500"><rect width="2000" height="1500" fill="hsl(${hue},45%,62%)"/><text x="1000" y="800" font-size="110" text-anchor="middle" fill="white" font-family="sans-serif">${label.replaceAll("&", "&amp;")}</text></svg>`;
  return new File([new Uint8Array(await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer())], `${label}.jpg`, { type: "image/jpeg" });
}
