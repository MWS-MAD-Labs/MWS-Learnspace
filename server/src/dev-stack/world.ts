import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { todayIn } from "../utils/date";
import type { Permission } from "../permissions";
import { UnitKey, actorById, actorByPerson, type DevActor } from "./actors";

// What the fake Central holds, in the shapes the Learnspace sync reads (see validation/central-*.ts).
export type CentralMember = { type: "EMPLOYEE"; id: string; person_id: string; email: string; full_name: string; job_position: string };
export type CentralYear = {
  academic_year_id: string;
  academic_year: string;
  start_date: string;
  end_date: string;
  semesters: { semester_id: string; name: string; position: number; start_date: string; end_date: string; half_end_date: string }[];
};
export type CentralClassRow = {
  class_id: string;
  class_name: string;
  grade_id: string;
  grade_name: string;
  additional_grade_ids: string[];
  additional_grade_names: string[];
  unit_id: string;
  unit_name: string;
  academic_year_id: string;
};
export type CentralGradeSubjectRow = { grade_id: string; grade_name: string; subject_id: string; subject_name: string; subject_pillar: string | null; subject_homeroom_held: boolean };
export type CentralAssignmentRow = { class_id: string; role: "HOMEROOM" | "SUPPORTING_HOMEROOM" | "SUBJECT_TEACHER"; subject: string | null; subject_id: string | null; subject_name: string | null; subject_pillar: string | null; subject_homeroom_held?: boolean; workforce_member: CentralMember };
export type CentralStudentRow = {
  id: string;
  person_id: string;
  nis: string;
  full_name: string;
  nick_name: string;
  email: string;
  gender: "MALE" | "FEMALE";
  status: "ACTIVE";
  current_grade_id: string;
  current_class_id: string | null;
  enrollment_start_date: string | null;
};
export type CentralSupportRow = { student_id: string; role: "SPECIAL_ED"; workforce_member: CentralMember };
export type CentralGuardianRow = {
  id: string;
  student_id: string;
  full_name: string;
  email: string;
  type: "FATHER" | "MOTHER" | "GUARDIAN";
  is_primary: boolean;
  phone: string | null;
};

export type CentralSpecialEducationRow = {
  id: string;
  person_id: string;
  nis: string;
  full_name: string;
  nick_name: string;
  email: string;
  current_grade_id: string;
  current_grade: string;
  current_class_id: string;
  current_class: string;
  need_types: ("LEARNING" | "SENSORY")[];
  learning_support_summary: string;
  accommodations: string;
  birth_date: string;
  address: string;
  phone: string;
  team: { principal: { person_id: string; full_name: string }; se_head: { person_id: string; full_name: string } };
  updated_at: string;
};

export type WorldUnit = { key: UnitKey; id: string; name: string };
export type WorldClass = CentralClassRow & { key: string; unitKey: UnitKey; homeroomId: string };

export const UNITS: readonly WorldUnit[] = [
  { key: UnitKey.KINDERGARTEN, id: "dev-unit-kindergarten", name: "Kindergarten" },
  { key: UnitKey.ELEMENTARY, id: "dev-unit-elementary", name: "Elementary" },
  { key: UnitKey.JUNIOR_HIGH, id: "dev-unit-junior-high", name: "Junior High" },
];

const unitOf = (key: UnitKey) => UNITS.find((unit) => unit.key === key)!;

const GRADES = {
  KG_A: { id: "dev-grade-kg-a", name: "Kindergarten A", unit: UnitKey.KINDERGARTEN },
  G1: { id: "dev-grade-1", name: "Grade 1", unit: UnitKey.ELEMENTARY },
  G2: { id: "dev-grade-2", name: "Grade 2", unit: UnitKey.ELEMENTARY },
  G7: { id: "dev-grade-7", name: "Grade 7", unit: UnitKey.JUNIOR_HIGH },
} as const;

type GradeKey = keyof typeof GRADES;
type ClassSpec = { key: string; name: string; grade: GradeKey; students: number; homeroom: string };

// 1A has 12 students so the 10 row paging shows; every class has a different homeroom teacher.
const CLASS_SPECS: readonly ClassSpec[] = [
  { key: "kg-a1", name: "Kindergarten A1", grade: "KG_A", students: 8, homeroom: "guru-tk" },
  { key: "g1-alpha", name: "Grade 1 Alpha", grade: "G1", students: 12, homeroom: "wali-kelas" },
  { key: "g1-beta", name: "Grade 1 Beta", grade: "G1", students: 6, homeroom: "guru-1b" },
  { key: "g2-alpha", name: "Grade 2 Alpha", grade: "G2", students: 5, homeroom: "guru-2a" },
  { key: "g7-alpha", name: "Grade 7 Alpha", grade: "G7", students: 5, homeroom: "guru-7a" },
];

// The subjects of every grade and the pillar of each. Mindfulness, Universal Support and PBL are held by the homeroom teachers: no subject teacher has them.
// MANY_SUBJECTS=24 adds that many electives to every grade, under every pillar, every fifth held by Homeroom, to see how the pages of a class look with many subjects.
const MANY_PILLARS = ["ARTISTIC_ABILITY", "PRACTICAL_SKILLS", "PASSION", "INTELLECT", "NATURALISTIC_ABILITY", "EXCELLENCE", "SOCIAL_RESPONSIBILITY", "SPIRITUAL_WELL_BEING"];
const ELECTIVES = Array.from({ length: Math.min(Number(process.env.MANY_SUBJECTS ?? 0) || 0, 36) }, (_, index) => `Elective ${index + 1}`);
const SUBJECTS_OF_GRADE = ["Mathematics", "English", "Science", "Mindfulness", "Universal Support", "PBL", ...ELECTIVES];
const HOMEROOM_HELD = new Set<string>(["Mindfulness", "Universal Support", "PBL", ...ELECTIVES.filter((_, index) => index % 5 === 4)]);
const PILLARS: Record<string, string> = {
  Science: "NATURALISTIC_ABILITY",
  Mindfulness: "SPIRITUAL_WELL_BEING",
  "Universal Support": "SOCIAL_RESPONSIBILITY",
  PBL: "PASSION",
  ...Object.fromEntries(ELECTIVES.map((name, index) => [name, MANY_PILLARS[index % MANY_PILLARS.length]!])),
};

const FIRST_NAMES = ["Alya", "Budi", "Citra", "Dimas", "Eka", "Farah", "Galih", "Hana", "Indra", "Jihan", "Kirana", "Lukman", "Maya", "Nadia", "Oka", "Putri", "Raka", "Salsa", "Tegar", "Umar", "Vina", "Wulan", "Xavier", "Yuni", "Zaki"];
const LAST_NAMES = ["Pratama", "Santoso", "Wijaya", "Lestari", "Hidayat", "Kusuma", "Permata", "Saputra"];

const member = (actor: DevActor): CentralMember => ({ type: "EMPLOYEE", id: `dev-emp-${actor.id}`, person_id: actor.personId, email: actor.email, full_name: actor.name, job_position: actor.role });

// The academic year that holds today: it began on the 1st of July, so the week, month and semester views always have days.
export function buildYear(today: string): CentralYear {
  const month = Number(today.slice(5, 7));
  const start = Number(today.slice(0, 4)) - (month >= 7 ? 0 : 1);
  return {
    academic_year_id: `dev-year-${start}`,
    academic_year: `${start}/${start + 1}`,
    start_date: `${start}-07-01`,
    end_date: `${start + 1}-06-30`,
    semesters: [
      { semester_id: `dev-semester-${start}-1`, name: "Semester 1", position: 1, start_date: `${start}-07-01`, end_date: `${start}-12-19`, half_end_date: `${start}-09-30` },
      { semester_id: `dev-semester-${start}-2`, name: "Semester 2", position: 2, start_date: `${start + 1}-01-04`, end_date: `${start + 1}-06-19`, half_end_date: `${start + 1}-03-31` },
    ],
  };
}

type Data = {
  year: CentralYear;
  classes: WorldClass[];
  assignments: CentralAssignmentRow[];
  gradeSubjects: CentralGradeSubjectRow[];
  students: CentralStudentRow[];
  supports: CentralSupportRow[];
  // Permissions a scenario took away from an actor, by actor id.
  withoutPermissions: Map<string, Permission[]>;
};

// The students that a special education teacher supports, by position in Grade 1 Alpha and Grade 1 Beta.
// The last student of Grade 1 Alpha has no support teacher on purpose.
const SUPPORT_PLAN: readonly { teacher: string; class: string; positions: number[] }[] = [
  { teacher: "guru-se", class: "g1-alpha", positions: [0, 1, 2] },
  { teacher: "guru-se-dua", class: "g1-beta", positions: [0] },
];

// The last student of Grade 1 Alpha has no support teacher but is marked Special Needs, so a teacher can still be assigned.
const UNSUPPORTED_SPECIAL_NEEDS_ID = "dev-student-12";

function build(today: string): Data {
  const year = buildYear(today);
  const classes: WorldClass[] = CLASS_SPECS.map((spec) => {
    const grade = GRADES[spec.grade];
    const unit = unitOf(grade.unit);
    return {
      key: spec.key,
      unitKey: unit.key,
      homeroomId: spec.homeroom,
      class_id: `dev-class-${spec.key}`,
      class_name: spec.name,
      grade_id: grade.id,
      grade_name: grade.name,
      additional_grade_ids: [],
      additional_grade_names: [],
      unit_id: unit.id,
      unit_name: unit.name,
      academic_year_id: year.academic_year_id,
    };
  });

  let counter = 0;
  const students: CentralStudentRow[] = [];
  const addStudent = (klass: WorldClass | null, gradeId: string, positionInClass: number) => {
    counter += 1;
    const first = FIRST_NAMES[(counter - 1) % FIRST_NAMES.length]!;
    const last = LAST_NAMES[(counter + positionInClass) % LAST_NAMES.length]!;
    const n = String(counter).padStart(2, "0");
    students.push({
      id: `dev-student-${n}`,
      person_id: `d3a20000-0000-4000-8000-0000000000${n}`,
      nis: `26${String(counter).padStart(5, "0")}`,
      full_name: `${first} ${last}`,
      nick_name: first,
      email: `${first.toLowerCase()}.${n}@students.dev.local`,
      gender: counter % 2 === 0 ? "MALE" : "FEMALE",
      status: "ACTIVE",
      current_grade_id: gradeId,
      current_class_id: klass?.class_id ?? null,
      enrollment_start_date: null,
    });
  };
  CLASS_SPECS.forEach((spec) => {
    const klass = classes.find((item) => item.key === spec.key)!;
    for (let position = 0; position < spec.students; position += 1) addStudent(klass, klass.grade_id, position);
  });
  // A student Central has not put in a class yet.
  addStudent(null, GRADES.G1.id, 0);

  // Central gives each subject an id that stays when it is renamed.
  const subjectId = (name: string) => `subject-${name.toLowerCase()}`;
  // The pillar of the philosophy of the school each subject is under.
  const pillarOf = (name: string) => PILLARS[name] ?? "INTELLECT";
  const assignments: CentralAssignmentRow[] = classes.map((klass) => ({
    class_id: klass.class_id,
    role: "HOMEROOM",
    subject: null,
    subject_id: null,
    subject_name: null,
    subject_pillar: null,
    workforce_member: member(actorById(klass.homeroomId)!),
  }));
  const alpha = classes.find((klass) => klass.key === "g1-alpha")!;
  assignments.push(
    { class_id: alpha.class_id, role: "SUPPORTING_HOMEROOM", subject: null, subject_id: null, subject_name: null, subject_pillar: null, workforce_member: member(actorById("guru-pendamping")!) },
    { class_id: alpha.class_id, role: "SUBJECT_TEACHER", subject: "Mathematics", subject_id: subjectId("Mathematics"), subject_name: "Mathematics", subject_pillar: pillarOf("Mathematics"), workforce_member: member(actorById("guru-math")!) },
    { class_id: alpha.class_id, role: "SUBJECT_TEACHER", subject: "English", subject_id: subjectId("English"), subject_name: "English", subject_pillar: pillarOf("English"), workforce_member: member(actorById("guru-english")!) },
    { class_id: alpha.class_id, role: "SUBJECT_TEACHER", subject: "Science", subject_id: subjectId("Science"), subject_name: "Science", subject_pillar: pillarOf("Science"), workforce_member: member(actorById("guru-mapel")!) },
  );
  // The subject teachers of the kindergarten and the junior high, one subject each, so every unit has a subject teacher to sign in as.
  const kindergarten = classes.find((klass) => klass.key === "kg-a1")!;
  const juniorHigh = classes.find((klass) => klass.key === "g7-alpha")!;
  assignments.push(
    { class_id: kindergarten.class_id, role: "SUBJECT_TEACHER", subject: "English", subject_id: subjectId("English"), subject_name: "English", subject_pillar: pillarOf("English"), workforce_member: member(actorById("guru-mapel-tk")!) },
    { class_id: juniorHigh.class_id, role: "SUBJECT_TEACHER", subject: "Mathematics", subject_id: subjectId("Mathematics"), subject_name: "Mathematics", subject_pillar: pillarOf("Mathematics"), workforce_member: member(actorById("guru-mapel-smp")!) },
  );
  // The electives of Grade 1 Alpha that are not held by Homeroom are taught by the three subject teachers of the class in turn.
  const teachers = ["guru-math", "guru-english", "guru-mapel"];
  ELECTIVES.filter((name) => !HOMEROOM_HELD.has(name)).forEach((name, index) => {
    assignments.push({ class_id: alpha.class_id, role: "SUBJECT_TEACHER", subject: name, subject_id: subjectId(name), subject_name: name, subject_pillar: pillarOf(name), workforce_member: member(actorById(teachers[index % teachers.length]!)!) });
  });
  const beta = classes.find((klass) => klass.key === "g1-beta")!;
  assignments.push({ class_id: beta.class_id, role: "SUBJECT_TEACHER", subject: "Mathematics", subject_id: subjectId("Mathematics"), subject_name: "Mathematics", subject_pillar: pillarOf("Mathematics"), workforce_member: member(actorById("guru-mapel")!) });
  // Mathematics of Grade 1 Beta has a second teacher, to see a subject with several teachers on the Subjects tab of a class.
  assignments.push({ class_id: beta.class_id, role: "SUBJECT_TEACHER", subject: "Mathematics", subject_id: subjectId("Mathematics"), subject_name: "Mathematics", subject_pillar: pillarOf("Mathematics"), workforce_member: member(actorById("guru-math")!) });

  const supports: CentralSupportRow[] = SUPPORT_PLAN.flatMap((plan) => {
    const klass = classes.find((item) => item.key === plan.class)!;
    const inClass = students.filter((student) => student.current_class_id === klass.class_id);
    return plan.positions.map((position) => ({ student_id: inClass[position]!.id, role: "SPECIAL_ED" as const, workforce_member: member(actorById(plan.teacher)!) }));
  });

  // The subjects of each grade: the three that have a subject teacher, and the ones the homeroom teachers hold (Mindfulness, Universal Support, PBL).
  const gradeSubjects: CentralGradeSubjectRow[] = [...new Map(classes.map((klass) => [klass.grade_id, klass.grade_name])).entries()].flatMap(([grade_id, grade_name]) =>
    SUBJECTS_OF_GRADE.map((name) => ({ grade_id, grade_name, subject_id: subjectId(name), subject_name: name, subject_pillar: pillarOf(name), subject_homeroom_held: HOMEROOM_HELD.has(name) })),
  );

  return { year, classes, assignments, gradeSubjects, students, supports, withoutPermissions: new Map() };
}

// The fake Central. Scenarios change it in memory; reset() puts it back, and a restart does the same.
export class DevWorld {
  data: Data;
  readonly #today: () => string;

  constructor(today: () => string = () => todayIn(SCHOOL_TIME_ZONE)) {
    this.#today = today;
    this.data = build(today());
  }

  reset() {
    this.data = build(this.#today());
  }

  today() {
    return this.#today();
  }

  years() {
    return [this.data.year];
  }

  classes(): CentralClassRow[] {
    return this.data.classes.map(({ key: _key, unitKey: _unit, homeroomId: _homeroom, ...row }) => row);
  }

  assignments() {
    return this.data.assignments;
  }

  gradeSubjects() {
    return this.data.gradeSubjects;
  }

  // The IEP lists, with the labels Learnspace already holds and one item it does not.
  iepCatalog() {
    const lists: Record<string, string[]> = {
      PLACEMENT: [
        "Kelas Reguler dengan dukungan tak langsung",
        "Kelas Reguler dengan bantuan guru pembimbing",
        "Kelas Reguler dengan bantuan penarikan ke pusat sumber",
        "Kelas khusus dengan integrasi sebagian",
        "Kelas khusus penuh",
      ],
      PERFORMANCE_AREA: [
        "Area Menulis dan Visual",
        "Area Membaca",
        "Area Sosial-Komunikasi",
        "Area Kognitif",
        "Area Regulasi Fokus & Interaksi Sosial",
        "Area Keterampilan Menulis & Bercerita",
        "Area Kosakata Bahasa (Inggris & Indonesia)",
        "Area Organisasi & Perencanaan Tugas",
        "Area Pemahaman Diri & Pendewasaan",
        "Area Advokasi Diri",
      ],
      ACCOMMODATION_INSTRUCTIONAL: [
        "Penggunaan planner atau agenda harian yang dikelola dan diisi sendiri oleh siswa",
        "Penerapan metode chunking, yaitu pemecahan tugas panjang menjadi beberapa sesi pendek",
        "Penyediaan instruksi tertulis ringkas untuk tugas berinstruksi bertahap",
        "Kewajiban melakukan self-editing dengan panduan COPS sebelum mengumpulkan tugas",
        "Pemodelan dan latihan peran untuk komunikasi asertif",
        "Penyusunan dan pemanfaatan kamus pribadi (personal dictionary) milik siswa",
        "Penggunaan isyarat non verbal yang disepakati bersama siswa sebagai pengganti teguran verbal",
        "Sesi refleksi dan evaluasi diri bersama guru secara berkala",
      ],
      ACCOMMODATION_ENVIRONMENT: [
        "Penempatan tempat duduk yang disesuaikan Visual Planner",
        "Ruangan terpisah untuk sesi khusus",
        "Guru pembimbing sebagai pemonitor akomodasi selama kegiatan pembelajaran di kelas",
        "Menyediakan calm corner, reading corner dan nature corner",
      ],
      ACCOMMODATION_ASSESSMENT: [
        "Memberikan waktu yang lebih panjang (untuk self-editing)",
        "Memberikan jeda dalam kegiatan sesuai dengan frekuensi",
        "Remedial",
        "Menyediakan metode penilaian berdasarkan dengan kemampuan siswa",
      ],
      EVALUATION_METHOD: [
        "Portofolio",
        "Contoh Pekerjaan",
        "Informal",
        "Pengamatan",
        "Berdasar Kurikulum",
        "Kriteria Khusus",
        "Rubrik Kinerja",
      ],
      PARENT_COMMUNICATION: [
        "Telepon",
        "Obrolan harian",
        "Laporan harian",
        "Laporan bulanan",
        "Laporan mingguan",
      ],
      NON_ACADEMIC_SERVICE: [
        "Resting (pemanfaatan waktu luang atau jeda)",
        "Komunikasi fungsional",
        "Motorik",
      ],
    };
    return Object.entries(lists).flatMap(([kind, labels]) => labels.map((label, index) => ({ id: `dev-iep-${kind.toLowerCase()}-${index + 1}`, kind, label, position: index + 1, is_active: true })));
  }

  students() {
    return this.data.students;
  }

  // What Central says of the health of a student: a height and a weight that differ from one student to the next, and the first six vaccines had.
  health(studentId: string) {
    const at = Math.max(0, this.data.students.findIndex((student) => student.id === studentId));
    return {
      blood_type: null,
      needs_assistance: false,
      height_cm: 140 + (at % 12) * 2.5,
      weight_kg: 32 + (at % 9) * 2.5,
      vaccines: ["POLIO", "DPT", "MEASLES", "HEPATITIS_B", "BCG", "MMR", "COVID_1", "COVID_2"].map((vaccine_type, index) => ({ vaccine_type, received: index < 6 })),
      notes: [
        { category: "HEALTH_INFO", description: "Wears glasses for reading.", status: "ACTIVE" },
        { category: "DIETARY_HABITS", description: "Brings snacks and rarely a main lunch.", status: "ACTIVE" },
      ],
    };
  }

  supports() {
    return this.data.supports;
  }

  // A mother and a father for every student, the father shared by the first two students (one parent of two children). The last student has none,
  // so a student without a guardian shows.
  guardians(): CentralGuardianRow[] {
    const students = this.data.students;
    const shared = students.slice(0, 2);
    return students.slice(0, -1).flatMap((student, index): CentralGuardianRow[] => [
      { id: `dev-guardian-mother-${student.id}`, student_id: student.id, full_name: `Ibu ${student.nick_name}`, email: `ibu.${student.nick_name.toLowerCase()}.${index + 1}@parents.dev.local`, type: "MOTHER", is_primary: true, phone: `0812-5550-${String(index + 1).padStart(4, "0")}` },
      // The first two students share a father; every other student has a father of their own.
      shared.includes(student)
        ? { id: `dev-guardian-father-${student.id}`, student_id: student.id, full_name: "Ayah Bersama", email: "ayah.bersama@parents.dev.local", type: "FATHER" as const, is_primary: false, phone: "0813-7770-0001" }
        : { id: `dev-guardian-father-${student.id}`, student_id: student.id, full_name: `Ayah ${student.nick_name}`, email: `ayah.${student.nick_name.toLowerCase()}.${index + 1}@parents.dev.local`, type: "FATHER" as const, is_primary: false, phone: `0813-6660-${String(index + 1).padStart(4, "0")}` },
    ]);
  }

  // Central lists a student here once marked Special Needs; the supported students are, plus one with no teacher yet.
  specialEducation(): CentralSpecialEducationRow[] {
    const supported = new Set(this.data.supports.map((support) => support.student_id));
    return this.data.students
      .filter((student) => (supported.has(student.id) || student.id === UNSUPPORTED_SPECIAL_NEEDS_ID) && student.current_class_id !== null)
      .map((student, index) => {
        const klass = this.data.classes.find((item) => item.class_id === student.current_class_id)!;
        const principal = actorById("kepala-sekolah")!;
        const head = actorById("koordinator-se")!;
        return {
          id: student.id,
          person_id: student.person_id,
          nis: student.nis,
          full_name: student.full_name,
          nick_name: student.nick_name,
          email: student.email,
          current_grade_id: student.current_grade_id,
          current_grade: klass.grade_name,
          current_class_id: klass.class_id,
          current_class: klass.class_name,
          need_types: ["LEARNING", "SENSORY"],
          learning_support_summary: `Works best with visual cues and short steps (${student.nick_name}).`,
          accommodations: "Use short instructions and reduce background noise.",
          birth_date: new Date(Date.UTC(2012 + (index % 3), index % 12, 10 + index)).toISOString(),
          address: `Jl. Merpati No. ${12 + index}, Ciputat, Tangerang Selatan`,
          phone: `0812${String(1000000 + index * 137).padStart(7, "0")}`,
          team: { principal: { person_id: principal.personId, full_name: principal.name }, se_head: { person_id: head.personId, full_name: head.name } },
          updated_at: new Date(`${this.#today()}T00:00:00.000Z`).toISOString(),
        };
      });
  }

  // The unit an employee belongs to in Central; null when the person is not an employee.
  employeeUnit(personId: string): { unit_id: string; full_name: string } | null {
    const actor = actorByPerson(personId);
    return actor ? { unit_id: unitOf(actor.unit).id, full_name: actor.name } : null;
  }

  // What Central says a person may do in Learnspace; null for someone with no access.
  entitlement(personId: string): { actor: DevActor; permissions: readonly string[] } | null {
    const actor = actorByPerson(personId);
    if (!actor || !actor.entitled) return null;
    const removed = this.data.withoutPermissions.get(actor.id) ?? [];
    return { actor, permissions: actor.permissions.filter((key) => !removed.includes(key)) };
  }

  classByKey(key: string) {
    return this.data.classes.find((klass) => klass.key === key);
  }
}

export const homeroomOf = (world: DevWorld, classKey: string): DevActor => actorById(world.classByKey(classKey)!.homeroomId)!;
