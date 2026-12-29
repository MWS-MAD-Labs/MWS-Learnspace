import { IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { parseIsoDate } from "../utils/date";
import { writeIepCards } from "./iep-narrative-flow";
import { approvedWeek, approvePlanIep, goalsByStatement, nameOf, samplePlanIep, semesterOn, weeksOf, writePlanIep, yearPlanOf, type WeekWords } from "./iep-seed-flow";

type Args = { today: string; month: string; studentId: string; teacher: AuthPrincipal; coordinator: AuthPrincipal };
type MonthGoal = { area: string; text: string; strategy: string[]; scores: number[]; outcomes: string[] };

// The goals of the sample, written as a school writes them, each with the way the teacher helps and how it went in each of up to five weeks:
// a score of 0 after the goal was reached means nothing more was written for it.
const GOALS: MonthGoal[] = [
  {
    area: "Area Sosial-Komunikasi",
    text: "Ananda mampu menjalankan 2 hingga 3 langkah instruksi secara berurutan (step by step) dalam dinamika kelompok kecil dengan tingkat konsistensi 80% dalam jangka waktu 2 bulan.",
    strategy: ["Explicit Instruction dengan penjelasan tugas yang terstruktur dan diulang", "Peran dan tanggung jawab yang jelas dalam kelompok"],
    scores: [2, 3, 3, 4, 4],
    outcomes: ["Masih menunggu teman memulai dan memilih bagian tugas yang paling mudah", "Mulai memegang peran researcher dengan satu pengingat", "Menyelesaikan dua langkah berurutan tanpa pengingat di kelompok kecil", "Menjalankan tiga langkah berurutan saat menyusun majalah mini", "Konsisten menjalankan instruksi bertahap, termasuk saat tugas berganti"],
  },
  {
    area: "Area Keterampilan Menulis & Bercerita",
    text: "Ananda mampu mengoperasikan kamus cetak atau digital untuk menemukan arti atau padanan kata yang dibutuhkan saat menulis pada 4 dari 5 kesempatan dalam jangka waktu 1 bulan.",
    strategy: ["Pola I Do, We Do, You Do dengan scaffolding", "Kamus cetak tersedia di meja"],
    scores: [3, 4, 5, 0, 0],
    outcomes: ["Bertanya arti kata baru, belum membuka kamus sendiri", "Membuka kamus cetak pada dua dari lima kata yang belum dipahami", "Membuka kamus secara mandiri pada jam istirahat dan mencatat kata barunya"],
  },
  {
    area: "Area Keterampilan Menulis & Bercerita",
    text: "Ananda mampu mempraktikkan proses self editing secara mandiri untuk menemukan dan memperbaiki minimal 80% kesalahan ejaan (typo) pada draf tulisan yang telah diselesaikannya dalam jangka waktu 3 bulan.",
    strategy: ["Read Aloud Editing", "COPS Editing Strategy (Capitalization, Overall appearance, Punctuation, Spelling)"],
    scores: [1, 2, 2, 3, 2],
    outcomes: ["Membaca ulang sesuai yang dimaksud sehingga kesalahan ejaan tidak terlihat", "Menemukan satu dari lima kesalahan setelah membaca keras", "Menemukan dua kesalahan dengan panduan COPS", "Menemukan sebagian besar kesalahan saat membaca keras perlahan", "Tergesa-gesa saat tugas padat sehingga kesalahan ketik kembali muncul"],
  },
  {
    area: "Area Advokasi Diri",
    text: "Ananda mampu mengenali dan mengidentifikasi tanda-tanda ketika dirinya mulai mengalami kesulitan, kelelahan, atau membutuhkan dukungan dalam situasi akademik pada 4 dari 5 kesempatan teramati dalam waktu 2 bulan.",
    strategy: ["Evaluation and Reinforcement of Self Advocacy", "Teknik De-escalation: kalimat penenang, instruksi sederhana, waktu jeda"],
    scores: [2, 3, 4, 4, 4],
    outcomes: ["Panik saat salah mengenakan seragam dan merasa pikirannya kosong saat pre-test", "Menyebutkan bahwa ia lelah setelah dibantu dengan pertanyaan pemandu", "Menyadari dirinya bingung dan berpindah tempat duduk dekat guru", "Menceritakan tanda kelelahannya sebelum tes dimulai", "Mengenali tanda kelelahan pada empat dari lima kesempatan"],
  },
  {
    area: "Area Advokasi Diri",
    text: "Ananda mampu menentukan bentuk dukungan yang sesuai dengan kebutuhannya (misalnya meminta klarifikasi instruksi, waktu jeda, atau bantuan tambahan) pada situasi akademik yang menantang pada 4 dari 5 kesempatan teramati dalam jangka waktu 4 bulan.",
    strategy: ["Latihan menyebutkan kebutuhan dengan kalimat tetap", "Kartu pilihan dukungan di meja"],
    scores: [2, 2, 3, 3, 4],
    outcomes: ["Menunggu guru menawarkan bantuan", "Memakai kartu dukungan setelah diingatkan", "Bertanya langsung kepada Subject Teacher saat membutuhkan penjelasan", "Meminta waktu jeda secara mandiri dan kembali mengerjakan tugas", "Memilih bentuk dukungan yang tepat pada soal lanjutan yang menantang"],
  },
];

const WEEK_NOTES: WeekWords[] = [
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

// The long term goal of each area of the goals above, for the Plan IEP they are written in.
const LONG_TERM: Record<string, string> = {
  "Area Sosial-Komunikasi": "Pada akhir semester, Ananda mampu bekerja dalam kelompok kecil dan menuntaskan bagiannya dengan pengingat seminimal mungkin.",
  "Area Keterampilan Menulis & Bercerita": "Pada akhir semester, Ananda mampu menulis teks pendek dengan pilihan kata yang tepat dan ejaan yang sudah ia periksa sendiri.",
  "Area Advokasi Diri": "Pada akhir semester, Ananda mampu mengenali kebutuhannya dan meminta dukungan yang sesuai secara mandiri.",
};

const longGoals = () =>
  Object.entries(LONG_TERM).map(([area, statement]) => ({
    area,
    statement,
    short_goals: GOALS.filter((goal) => goal.area === area).map((goal) => ({ statement: goal.text, strategies: goal.strategy.map((title) => ({ title, description: "Dipakai pada setiap sesi dan ditinjau bersama setiap akhir pekan." })) })),
  }));

// The Plan IEP of the semester with the goals above, approved as the month began. One the student has already is used when it holds those goals,
// so a second month of the same student goes on from the first.
async function programFor(studentId: string, semester: Awaited<ReturnType<typeof semesterOn>>, openedOn: string, teacher: AuthPrincipal, coordinator: AuthPrincipal): Promise<string> {
  const approved = await prismaClient.iepProgram.findFirst({ where: { student_id: studentId, semester_id: semester.id, status: "APPROVED" }, select: { id: true } });
  if (approved) return approved.id;
  const name = await nameOf(studentId);
  const program = await writePlanIep({ studentId, semester, content: await samplePlanIep(name, longGoals(), studentId), teacher });
  await approvePlanIep({ program, openedOn, parent: `Ibu ${name}`, teacher, coordinator });
  return program.id;
}

// One whole month for a student: five goals of the Plan IEP worked on in the weeks of the month that began by today, each week with its own notes
// and a photo and approved by the coordinator, and the monthly report built with the narrative written. It adds this month for this student and
// touches nothing else, so it can be put beside the data of the UAT that is already there.
export async function seedIepMonth({ today, month, studentId, teacher, coordinator }: Args): Promise<{ weeks: number; goals: number; photos: number; reportId: string | null }> {
  const semester = await semesterOn(`${month}-15`);
  const plan = await yearPlanOf(studentId, semester, today);
  const weeks = (await weeksOf(semester, plan, today)).filter((week) => week.month === month).slice(0, 5);
  if (weeks.length === 0) throw new Error(`There is no school week for ${month} yet.`);
  const programId = await programFor(studentId, semester, weeks[0]!.start, teacher, coordinator);
  const goalIds = await goalsByStatement(plan.id, programId, teacher);
  if (GOALS.some((goal) => !goalIds.has(goal.text))) throw new Error("The student has a Plan IEP with other goals; choose another student.");

  // A goal reached in a month that was filled before is not worked on again.
  const active = new Set((await prismaClient.iepGoal.findMany({ where: { plan_id: plan.id, status: "ACTIVE" }, select: { id: true } })).map((goal) => goal.id));
  const goals = GOALS.filter((goal) => active.has(goalIds.get(goal.text)!));
  for (const [index, week] of weeks.entries()) {
    const work = goals.flatMap((goal) => {
      const score = goal.scores[index]!;
      if (score === 0) return [];
      return [{ goalId: goalIds.get(goal.text)!, score, reached: score === 5 && goal.scores[index + 1] === 0, strategy: goal.strategy, outcome: goal.outcomes[index]! }];
    });
    await approvedWeek({ planId: plan.id, week, work, words: WEEK_NOTES[index % WEEK_NOTES.length]!, month: { narrative: NARRATIVE, recommendations: RECOMMENDATIONS }, photo: index, teacher, coordinator });
  }

  // The monthly report was built as the weeks were approved, and its observation and recommendations come from the last week.
  const monthly = await monthlyOf(studentId, weeks[0]!.start);
  return { weeks: weeks.length, goals: goals.length, photos: weeks.length, reportId: monthly?.id ?? null };
}

// The monthly report that holds a day.
const monthlyOf = (studentId: string, day: string) =>
  prismaClient.iepReport.findFirst({ where: { student_id: studentId, report_type: IepReportType.MONTHLY, period_start: { lte: parseIsoDate(day) }, period_end: { gte: parseIsoDate(day) } }, select: { id: true } });

// Writes the descriptive observation and the recommendations of the monthly report of a month that was already filled, as the seed does when it
// makes the month. The teacher is the one who writes them, so the report must not have gone to review.
export async function refreshIepMonthText({ month, studentId, teacher }: { month: string; studentId: string; teacher: AuthPrincipal }): Promise<string | null> {
  const found = await monthlyOf(studentId, `${month}-15`);
  if (!found) return null;
  await writeIepCards(found.id, teacher, { NARRATIVE, RECOMMENDATIONS });
  return found.id;
}
