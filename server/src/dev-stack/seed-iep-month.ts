import sharp from "sharp";
import { IepReviewCommand, IepReviewStage } from "../constants/iep";
import { IepReadiness, IepReportStatus, IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { IepAttachmentService } from "../service/iep-attachment-service";
import { IepEvidenceService } from "../service/iep-evidence-service";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { IepReportReviewService } from "../service/iep-report-review-service";
import { IepReportService } from "../service/iep-report-service";
import { IepService } from "../service/iep-service";
import { serializable } from "../utils/iep-transaction";
import { parseIsoDate } from "../utils/date";
import { planUnits } from "../utils/iep-plan-period";
import type { IepEvidenceEntryRequest } from "../validation/iep-evidence-validation";

// `carried` is a goal the plan takes from the month before, as the system does; the goals that are carried come first, in the order they had.
type GoalSpec = { text: string; strategy: string[]; scores: number[]; outcomes: string[]; shortGoalId?: string | null; carried?: boolean };
type NoteSpec = { strengths: string; challenges: string; special_note: string | null; home: string[] };
// What is written for the month: its goals with the score and the words of each week, the notes of the weeks, and what the teacher writes over the month.
export type MonthScript = { goals: GoalSpec[]; notes: NoteSpec[]; narrative: string; recommendations: string[]; photoWeeks: number[] };
type Args = { today: string; month: string; studentId: string; teacher: AuthPrincipal; coordinator: AuthPrincipal; script?: MonthScript };

// The goals of the sample, written as a school writes them, each with the way the teacher helps and how it went in each of up to five weeks:
// a score of 0 after the goal was reached means nothing more was written for it.
const GOALS: GoalSpec[] = [
  {
    text: "Ananda mampu menjalankan 2 hingga 3 langkah instruksi secara berurutan (step by step) dalam dinamika kelompok kecil dengan tingkat konsistensi 80% dalam jangka waktu 2 bulan.",
    strategy: ["Explicit Instruction dengan penjelasan tugas yang terstruktur dan diulang", "Peran dan tanggung jawab yang jelas dalam kelompok"],
    scores: [2, 3, 3, 4, 4],
    outcomes: ["Masih menunggu teman memulai dan memilih bagian tugas yang paling mudah", "Mulai memegang peran researcher dengan satu pengingat", "Menyelesaikan dua langkah berurutan tanpa pengingat di kelompok kecil", "Menjalankan tiga langkah berurutan saat menyusun majalah mini", "Konsisten menjalankan instruksi bertahap, termasuk saat tugas berganti"],
  },
  {
    text: "Ananda mampu mengoperasikan kamus cetak atau digital untuk menemukan arti atau padanan kata yang dibutuhkan saat menulis pada 4 dari 5 kesempatan dalam jangka waktu 1 bulan.",
    strategy: ["Pola I Do, We Do, You Do dengan scaffolding", "Kamus cetak tersedia di meja"],
    scores: [3, 4, 5, 0, 0],
    outcomes: ["Bertanya arti kata baru, belum membuka kamus sendiri", "Membuka kamus cetak pada dua dari lima kata yang belum dipahami", "Membuka kamus secara mandiri pada jam istirahat dan mencatat kata barunya"],
  },
  {
    text: "Ananda mampu mempraktikkan proses self editing secara mandiri untuk menemukan dan memperbaiki minimal 80% kesalahan ejaan (typo) pada draf tulisan yang telah diselesaikannya dalam jangka waktu 3 bulan.",
    strategy: ["Read Aloud Editing", "COPS Editing Strategy (Capitalization, Overall appearance, Punctuation, Spelling)"],
    scores: [1, 2, 2, 3, 2],
    outcomes: ["Membaca ulang sesuai yang dimaksud sehingga kesalahan ejaan tidak terlihat", "Menemukan satu dari lima kesalahan setelah membaca keras", "Menemukan dua kesalahan dengan panduan COPS", "Menemukan sebagian besar kesalahan saat membaca keras perlahan", "Tergesa-gesa saat tugas padat sehingga kesalahan ketik kembali muncul"],
  },
  {
    text: "Ananda mampu mengenali dan mengidentifikasi tanda-tanda ketika dirinya mulai mengalami kesulitan, kelelahan, atau membutuhkan dukungan dalam situasi akademik pada 4 dari 5 kesempatan teramati dalam waktu 2 bulan.",
    strategy: ["Evaluation and Reinforcement of Self Advocacy", "Teknik De-escalation: kalimat penenang, instruksi sederhana, waktu jeda"],
    scores: [2, 3, 4, 4, 4],
    outcomes: ["Panik saat salah mengenakan seragam dan merasa pikirannya kosong saat pre-test", "Menyebutkan bahwa ia lelah setelah dibantu dengan pertanyaan pemandu", "Menyadari dirinya bingung dan berpindah tempat duduk dekat guru", "Menceritakan tanda kelelahannya sebelum tes dimulai", "Mengenali tanda kelelahan pada empat dari lima kesempatan"],
  },
  {
    text: "Ananda mampu menentukan bentuk dukungan yang sesuai dengan kebutuhannya (misalnya meminta klarifikasi instruksi, waktu jeda, atau bantuan tambahan) pada situasi akademik yang menantang pada 4 dari 5 kesempatan teramati dalam jangka waktu 4 bulan.",
    strategy: ["Latihan menyebutkan kebutuhan dengan kalimat tetap", "Kartu pilihan dukungan di meja"],
    scores: [2, 2, 3, 3, 4],
    outcomes: ["Menunggu guru menawarkan bantuan", "Memakai kartu dukungan setelah diingatkan", "Bertanya langsung kepada Subject Teacher saat membutuhkan penjelasan", "Meminta waktu jeda secara mandiri dan kembali mengerjakan tugas", "Memilih bentuk dukungan yang tepat pada soal lanjutan yang menantang"],
  },
];

const WEEK_NOTES = [
  { strengths: "Ananda antusias berbagi ide dan bersedia bertukar pikiran bersama guru.", challenges: "Masih menunggu inisiasi teman sebelum memulai pekerjaan kelompok.", special_note: null, home: ["Ajak Ananda menceritakan satu hal yang ia kerjakan di sekolah hari ini.", "Biasakan memberi instruksi dua langkah di rumah, misalnya menyiapkan tas lalu sepatu."] },
  { strengths: "Daya tangkap pola instruksi bertahap sangat baik, cukup melihat satu contoh dari guru.", challenges: "Fokus sempat berpindah ke topik lain saat berada di Coding Lab.", special_note: "Ananda sempat kelelahan setelah pelajaran padat dan membutuhkan waktu jeda di ruang tenang.", home: ["Pastikan Ananda tidur cukup pada malam hari.", "Apresiasi keberaniannya meminta waktu jeda ketika lelah.", "Baca cerita berbahasa Indonesia bersama dan tanyakan arti kata baru."] },
  { strengths: "Berani bertanya langsung kepada guru mata pelajaran ketika membutuhkan penjelasan.", challenges: "Kecepatan mengerjakan terlalu tinggi saat ingin mengejar waktu sehingga kurang teliti.", special_note: null, home: ["Terapkan panduan COPS setelah draf tulisan selesai di rumah.", "Catat kata baru ke dalam kamus pribadi."] },
  { strengths: "Mampu mempertahankan fokus dari sumber distraksi dan mempresentasikan ide bersama kelompok.", challenges: "Masih perlu bimbingan membedakan informasi yang pernah didengar dengan pemahaman konsep yang utuh.", special_note: null, home: ["Tata rutinitas pagi setelah ibadah subuh agar Ananda tidak kembali tertidur.", "Minta Ananda menjelaskan ulang konsep yang baru dipelajari dengan kalimatnya sendiri."] },
  { strengths: "Kematangan advokasi diri terlihat jelas; Ananda memilih dukungan yang ia butuhkan.", challenges: "Ketelitian saat menyunting tulisan sendiri masih perlu dilatih.", special_note: null, home: ["Dampingi Ananda mengelola ritme kerja saat menulis agar tidak terburu-buru.", "Berikan apresiasi atas ketangguhan mentalnya menuntaskan tes."] },
];

const NARRATIVE = [
  "Senang sekali dapat mendampingi dan belajar bersama Ananda pada bulan ini. Sepanjang bulan ini Ananda memperlihatkan kekuatan yang menonjol pada kematangan advokasi diri, ketangguhan mental saat menghadapi tekanan akademik, serta daya tangkap kognitif yang sangat baik dalam proses pembelajarannya.",
  "Pada area dinamika kelompok kecil, di awal bulan Ananda masih cenderung mengamati teman-temannya dan menunggu inisiasi sebelum memulai pekerjaan bersama. Melalui dukungan Explicit Instruction dengan penjelasan tugas yang terstruktur dan diulang, Ananda mampu berpartisipasi aktif ketika memiliki peran dan tanggung jawab yang jelas.",
  "Pada aspek bahasa dan literasi, Ananda menunjukkan inisiatif dan rasa ingin tahu yang bertumbuh: ia aktif menanyakan arti kata baru dan mulai membuka kamus cetak secara mandiri. Area yang masih memerlukan penguatan adalah pengelolaan beban kerja kognitif, pengaturan ritme pengerjaan tugas agar tidak tergesa-gesa, dan ketelitian saat menyunting tulisan sendiri.",
].join("\n\n");

const RECOMMENDATIONS = [
  "Akan sangat baik apabila Bapak/Ibu memberikan apresiasi penuh atas ketangguhan mental dan kematangan advokasi diri Ananda, seperti keberaniannya meminta waktu jeda dan mengklarifikasi informasi kepada guru secara santun.",
  "Akan sangat baik apabila Bapak/Ibu mendampingi Ananda mengelola ritme kerja saat menulis di rumah dengan panduan pemeriksaan ulang COPS (Capitalization, Overall appearance, Punctuation, Spelling) setelah draf selesai ditulis.",
  "Akan sangat baik apabila Bapak/Ibu melibatkan Ananda dalam kegiatan membaca cerita berbahasa Indonesia bersama dan mengarahkannya mencatat kata-kata baru ke dalam kamus pribadinya.",
  "Akan sangat baik apabila Bapak/Ibu membantu menyeimbangkan beban kerja otak Ananda dengan memantau waktu istirahat dan menata rutinitas pagi agar Ananda dapat mengikuti sesi pagi di sekolah dengan kondisi segar.",
];

// A flat picture of the work of a week, big enough to be kept as a photo of the evidence.
const picture = (index: number) =>
  sharp({ create: { width: 1600, height: 1200, channels: 3, background: ["#e8d5d7", "#d9e4ec", "#e4ead5"][index % 3]! } })
    .composite([{ input: Buffer.from(`<svg width="1600" height="1200" xmlns="http://www.w3.org/2000/svg"><rect x="320" y="260" width="960" height="680" rx="40" fill="#7e1518" opacity="0.85"/><circle cx="800" cy="600" r="210" fill="#ffffff" opacity="0.9"/></svg>`) }])
    .png()
    .toBuffer();

// One whole month for a student: five goals written about in every week of the plan, each week with its own notes, a special note, two photos, every
// weekly report approved by the coordinator, and the monthly report built with the narrative written. It adds this month for this student and
// touches nothing else, so it can be put beside the data of the UAT that is already there.
export async function seedIepMonth({ today, month, studentId, teacher, coordinator, script }: Args): Promise<{ weeks: number; goals: number; photos: number; reportId: string | null }> {
  const written: MonthScript = script ?? { goals: GOALS, notes: WEEK_NOTES, narrative: NARRATIVE, recommendations: RECOMMENDATIONS, photoWeeks: [1, 2] };
  const periods = await IepPlanAutomationService.schoolPeriods(today);
  const probe = `${month}-15`;
  const period = periods.find((item) => item.start <= probe && probe <= item.end);
  if (!period) throw new Error(`There is no school period for ${month}.`);
  await IepPlanAutomationService.prepare(studentId, [period]);
  const plan = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: studentId, period_start: parseIsoDate(period.start) }, select: { id: true } });
  const planId = plan.id;
  if ((await prismaClient.iepWeeklyEvidence.count({ where: { plan_id: planId } })) > 0) throw new Error(`The plan of ${month} already has evidence; choose another month or student.`);

  const weeks = planUnits(period.start, period.end, period.weeks ?? 1).map((unit) => unit.start).filter((start) => start <= today).slice(0, 5);
  // The goals still active in the month before carry into this one, as they do when the teacher opens it.
  const carriedCount = written.goals.filter((goal) => goal.carried).length;
  if (carriedCount > 0) {
    const filled = await serializable((tx) => IepService.fillFromPrevious(tx, planId, teacher));
    const have = await prismaClient.iepGoal.count({ where: { plan_id: planId } });
    if (!filled || have !== carriedCount) throw new Error(`The plan of ${month} carried ${have} goals from the month before, not ${carriedCount}.`);
  }
  for (const goal of written.goals.filter((item) => !item.carried)) await IepService.addGoal(planId, { goal_points: [goal.text], strategy_points: goal.strategy, short_goal_id: goal.shortGoalId ?? null }, teacher);
  const design = await IepService.getPlan(planId, teacher);
  const ready = await IepService.setReadiness(planId, { expected_version: design.version, readiness: IepReadiness.READY }, coordinator);
  const goals = ready.goals;

  let photos = 0;
  for (const [index, week] of weeks.entries()) {
    const entries: IepEvidenceEntryRequest[] = goals.flatMap((goal, position) => {
      const source = written.goals[position]!;
      const score = source.scores[index] ?? 0;
      if (score === 0) return [];
      const reached = source.scores[index + 1] === 0 && score === 5;
      return [{ goal_id: goal.id, expected_goal_lifecycle_version: goal.lifecycle_version, score, achievement_confirmed: reached, strategy_support: source.strategy.join("\n"), response_outcome: source.outcomes[index]! }];
    });
    const notes = written.notes[index % written.notes.length]!;
    const body = { week_starting: week, entries, strengths: notes.strengths, challenges: notes.challenges, special_note: notes.special_note, home_school_points: notes.home };
    await IepEvidenceService.save(planId, { ...body, expected_version: 0 }, teacher);
    // Two weeks have a photo of the work.
    if (written.photoWeeks.includes(index)) {
      await IepAttachmentService.upload(planId, { week_starting: week }, new File([new Uint8Array(await picture(index))], `work-week-${index + 1}.png`, { type: "image/png" }), teacher);
      photos += 1;
    }
    const saved = await prismaClient.iepWeeklyEvidence.findUniqueOrThrow({ where: { plan_id_week_starting: { plan_id: planId, week_starting: parseIsoDate(week) } }, select: { version: true } });
    await IepEvidenceService.submit(planId, { ...body, expected_version: saved.version }, teacher);
    // Submitting sends the weekly report to the coordinator; the coordinator approves it.
    const found = await prismaClient.iepReport.findFirstOrThrow({ where: { plan_id: planId, period_start: parseIsoDate(week) }, select: { id: true } });
    let report = await IepReportService.get(found.id, teacher);
    if (report.status !== IepReportStatus.COORDINATOR_REVIEW) report = await IepReportService.submit(report.id, { expected_version: report.version, expected_report_version_id: report.current.id }, teacher);
    await IepReportReviewService.decide(report.id, IepReviewStage.COORDINATOR, { command: IepReviewCommand.APPROVE, expected_version: report.version, expected_report_version_id: report.current.id }, coordinator);
  }

  // The monthly report was built as the weeks were approved; the teacher writes what the month shows.
  const monthly = await prismaClient.iepReport.findFirst({ where: { student_id: studentId, report_type: IepReportType.MONTHLY, period_start: { gte: parseIsoDate(period.start) }, period_end: { lte: parseIsoDate(period.end) } }, select: { id: true } });
  if (monthly) {
    const report = await IepReportService.get(monthly.id, teacher);
    await IepReportService.setNarrative(monthly.id, { expected_version: report.version, narrative: written.narrative, recommendations: written.recommendations, goal_notes: [] }, teacher);
  }
  return { weeks: weeks.length, goals: goals.length, photos, reportId: monthly?.id ?? null };
}

// Writes the descriptive observation and the recommendations of the monthly report of a month that was already filled, as the seed does when it
// makes the month. The teacher is the one who writes them, so the report must not have gone to review.
export async function refreshIepMonthText({ month, studentId, teacher }: { month: string; studentId: string; teacher: AuthPrincipal }): Promise<string | null> {
  const found = await prismaClient.iepReport.findFirst({ where: { student_id: studentId, report_type: IepReportType.MONTHLY, period_start: { gte: parseIsoDate(`${month}-01`) }, period_end: { lte: parseIsoDate(`${month}-31`) } }, select: { id: true } });
  if (!found) return null;
  const report = await IepReportService.get(found.id, teacher);
  await IepReportService.setNarrative(found.id, { expected_version: report.version, narrative: NARRATIVE, recommendations: RECOMMENDATIONS, goal_notes: [] }, teacher);
  return found.id;
}
