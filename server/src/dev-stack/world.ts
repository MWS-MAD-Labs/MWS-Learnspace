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
export type CentralReligionRow = { student_id: string; religion: string; religion_other: string | null };

// The religion of the students in turn, most of them Muslim, so a class has several religions to write Religion for. One names an Other religion.
const RELIGION_TURNS = ["ISLAM", "ISLAM", "PROTESTANTISM", "ISLAM", "CATHOLICISM", "ISLAM", "HINDUISM", "ISLAM", "BUDDHISM", "ISLAM", "ISLAM", "OTHER"] as const;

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

// The subjects of each grade, as the school teaches them.
const KINDERGARTEN_SUBJECTS = ["Arts (Painting and Drawing)", "Music", "Arts & Craft", "Physical Education", "Work Habits", "Cooking", "Numeracy", "Literacy", "Scientific Experimental Enquiry", "Gardening & Farming", "Sustainability", "Character Building", "Social & Emotional Health"];
const GRADE_1_2_SUBJECTS = ["Arts (Painting and Drawing)", "Music", "Physical Education", "MakerSpace", "Work Habits", "Cooking", "Math", "Bahasa Indonesia", "English", "PBL", "Gardening & Farming", "Sustainability", "Religion", "Character Building", "Social & Emotional Health"];
const GRADE_3_5_SUBJECTS = ["Choir", "Design", "Painting", "Performing Arts", "Crocheting", "MakerSpace", "Pottery", "Weaving", "Physical Education", "Work Habits", "Cooking", "Math", "Bahasa Indonesia", "English", "PBL", "Universal Learner Skills", "Language Learning", "Game Designers", "History Quest", "World Explorer", "Coding", "Gardening", "Sustainability", "Digital Citizenship", "Religion", "Character Building", "Social & Emotional Health"];
const GRADE_6_SUBJECTS = ["Arts (Painting and Drawing)", "Music", "Physical Education", "MakerSpace", "Work Habits", "Cooking", "Coding", "Math", "Bahasa Indonesia", "English", "PBL", "Japanese", "Gardening & Farming", "Sustainability", "Digital Citizenship", "Religion", "Character Building", "Social & Emotional Health"];
const JUNIOR_HIGH_COMMON_SUBJECTS = ["Universal Learner Skills", "Critical Thinking & Problem Solving in Global Context", "Work Habits", "Cooking", "Sport", "Digital Citizenship", "Passion Connection", "Science", "Social Studies", "Bahasa Indonesia", "English", "Math", "Bahasa Indonesia Literacy", "English Language Literacy", "Math Literacy", "Gardening", "Excellence", "Social Responsibility", "Sustainability", "Religion", "Social & Emotional Health"];
const GRADE_9_EXCLUSIVE_SUBJECTS = ["Science Investigation", "Research"];
const GRADE_7_SELF_EXPLORATION = ["Elements and Principles of Art", "Arts & Crafts", "Band", "Dance, Culture, and Identity", "Breath, Balance and Focus", "Logic Through Code", "Storycraft & Imagination", "Place, People & Planet", "Divergent Thinking Skills"];
const GRADE_8_SELF_EXPLORATION = ["Exploring Traditional Art", "Song Composition", "Traditional Dance", "Racket & Individual Sports", "Systems & Interactive Design", "Voice, Genre & Meaning", "Data, Patterns & Evidence", "Earth Systems & Human Movement", "Critical Thinking Skills"];
const GRADE_9_SELF_EXPLORATION = ["Fine Arts", "Music Composition", "Theatre", "Power, Speed and Agility", "Computational Design for Real Problems", "Narrative, Identity & Human Questions", "Power, Change, and Civilization", "Models, Data & Visual Thinking", "Scientific Investigation & Reasoning"];

const GRADES = {
  KG_A: { id: "dev-grade-kg-a", name: "Kindergarten A", unit: UnitKey.KINDERGARTEN, subjects: KINDERGARTEN_SUBJECTS },
  G1: { id: "dev-grade-1", name: "Grade 1", unit: UnitKey.ELEMENTARY, subjects: GRADE_1_2_SUBJECTS },
  G2: { id: "dev-grade-2", name: "Grade 2", unit: UnitKey.ELEMENTARY, subjects: GRADE_1_2_SUBJECTS },
  G3: { id: "dev-grade-3", name: "Grade 3", unit: UnitKey.ELEMENTARY, subjects: GRADE_3_5_SUBJECTS },
  G4: { id: "dev-grade-4", name: "Grade 4", unit: UnitKey.ELEMENTARY, subjects: GRADE_3_5_SUBJECTS },
  G5: { id: "dev-grade-5", name: "Grade 5", unit: UnitKey.ELEMENTARY, subjects: GRADE_3_5_SUBJECTS },
  G6: { id: "dev-grade-6", name: "Grade 6", unit: UnitKey.ELEMENTARY, subjects: GRADE_6_SUBJECTS },
  G7: { id: "dev-grade-7", name: "Grade 7", unit: UnitKey.JUNIOR_HIGH, subjects: [...JUNIOR_HIGH_COMMON_SUBJECTS, ...GRADE_7_SELF_EXPLORATION] },
  G8: { id: "dev-grade-8", name: "Grade 8", unit: UnitKey.JUNIOR_HIGH, subjects: [...JUNIOR_HIGH_COMMON_SUBJECTS, ...GRADE_8_SELF_EXPLORATION] },
  G9: { id: "dev-grade-9", name: "Grade 9", unit: UnitKey.JUNIOR_HIGH, subjects: [...JUNIOR_HIGH_COMMON_SUBJECTS, ...GRADE_9_EXCLUSIVE_SUBJECTS, ...GRADE_9_SELF_EXPLORATION] },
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
  { key: "g3-alpha", name: "Grade 3 Alpha", grade: "G3", students: 4, homeroom: "guru-3a" },
  { key: "g4-alpha", name: "Grade 4 Alpha", grade: "G4", students: 4, homeroom: "guru-4a" },
  { key: "g5-alpha", name: "Grade 5 Alpha", grade: "G5", students: 4, homeroom: "guru-5a" },
  { key: "g6-alpha", name: "Grade 6 Alpha", grade: "G6", students: 4, homeroom: "guru-6a" },
  { key: "g8-alpha", name: "Grade 8 Alpha", grade: "G8", students: 4, homeroom: "guru-8a" },
  { key: "g9-alpha", name: "Grade 9 Alpha", grade: "G9", students: 4, homeroom: "guru-9a" },
];

// The pillar of the philosophy of the school each subject is under, one for every grade that has it.
// MANY_SUBJECTS=24 adds that many electives to every grade, under every pillar, every fifth held by Homeroom, to see how the pages of a class look with many subjects.
const MANY_PILLARS = ["ARTISTIC_ABILITY", "PRACTICAL_SKILLS", "PASSION", "INTELLECT", "NATURALISTIC_ABILITY", "EXCELLENCE", "SOCIAL_RESPONSIBILITY", "SPIRITUAL_WELL_BEING"];
const ELECTIVES = Array.from({ length: Math.min(Number(process.env.MANY_SUBJECTS ?? 0) || 0, 36) }, (_, index) => `Elective ${index + 1}`);
const PILLAR_SUBJECTS: Record<string, readonly string[]> = {
  ARTISTIC_ABILITY: ["Arts (Painting and Drawing)", "Music", "Arts & Craft", "Choir", "Design", "Painting", "Performing Arts", "Crocheting", "Pottery", "Weaving"],
  PRACTICAL_SKILLS: ["Physical Education", "Work Habits", "Cooking", "MakerSpace", "Coding", "Universal Learner Skills", "Critical Thinking & Problem Solving in Global Context", "Sport", "Digital Citizenship", "Passion Connection"],
  PASSION: ["PBL", "Game Designers", ...GRADE_7_SELF_EXPLORATION, ...GRADE_8_SELF_EXPLORATION, ...GRADE_9_SELF_EXPLORATION],
  INTELLECT: ["Numeracy", "Literacy", "Scientific Experimental Enquiry", "Math", "Bahasa Indonesia", "English", "Language Learning", "History Quest", "World Explorer", "Japanese", "Science", "Social Studies", "Bahasa Indonesia Literacy", "English Language Literacy", "Math Literacy", ...GRADE_9_EXCLUSIVE_SUBJECTS],
  NATURALISTIC_ABILITY: ["Gardening & Farming", "Gardening"],
  EXCELLENCE: ["Excellence"],
  SOCIAL_RESPONSIBILITY: ["Social Responsibility", "Sustainability"],
  SPIRITUAL_WELL_BEING: ["Religion", "Character Building", "Social & Emotional Health"],
};
export const PILLARS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(PILLAR_SUBJECTS).flatMap(([pillar, names]) => names.map((name) => [name, pillar]))),
  ...Object.fromEntries(ELECTIVES.map((name, index) => [name, MANY_PILLARS[index % MANY_PILLARS.length]!])),
};
// Central gives each subject one id, the same in every grade, that stays when it is renamed.
export const subjectId = (name: string) => `subject-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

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
    { class_id: alpha.class_id, role: "SUBJECT_TEACHER", subject: "Math", subject_id: subjectId("Math"), subject_name: "Math", subject_pillar: pillarOf("Math"), workforce_member: member(actorById("guru-math")!) },
    { class_id: alpha.class_id, role: "SUBJECT_TEACHER", subject: "English", subject_id: subjectId("English"), subject_name: "English", subject_pillar: pillarOf("English"), workforce_member: member(actorById("guru-english")!) },
    { class_id: alpha.class_id, role: "SUBJECT_TEACHER", subject: "Bahasa Indonesia", subject_id: subjectId("Bahasa Indonesia"), subject_name: "Bahasa Indonesia", subject_pillar: pillarOf("Bahasa Indonesia"), workforce_member: member(actorById("guru-mapel")!) },
  );
  // The subject teachers of the kindergarten and the junior high, one subject each, so every unit has a subject teacher to sign in as.
  const kindergarten = classes.find((klass) => klass.key === "kg-a1")!;
  const juniorHigh = classes.find((klass) => klass.key === "g7-alpha")!;
  assignments.push(
    { class_id: kindergarten.class_id, role: "SUBJECT_TEACHER", subject: "Literacy", subject_id: subjectId("Literacy"), subject_name: "Literacy", subject_pillar: pillarOf("Literacy"), workforce_member: member(actorById("guru-mapel-tk")!) },
    { class_id: juniorHigh.class_id, role: "SUBJECT_TEACHER", subject: "Math", subject_id: subjectId("Math"), subject_name: "Math", subject_pillar: pillarOf("Math"), workforce_member: member(actorById("guru-mapel-smp")!) },
  );
  // The electives of Grade 1 Alpha that are not held by Homeroom are taught by the three subject teachers of the class in turn.
  const teachers = ["guru-math", "guru-english", "guru-mapel"];
  ELECTIVES.filter((_, index) => index % 5 !== 4).forEach((name, index) => {
    assignments.push({ class_id: alpha.class_id, role: "SUBJECT_TEACHER", subject: name, subject_id: subjectId(name), subject_name: name, subject_pillar: pillarOf(name), workforce_member: member(actorById(teachers[index % teachers.length]!)!) });
  });
  const beta = classes.find((klass) => klass.key === "g1-beta")!;
  assignments.push({ class_id: beta.class_id, role: "SUBJECT_TEACHER", subject: "Math", subject_id: subjectId("Math"), subject_name: "Math", subject_pillar: pillarOf("Math"), workforce_member: member(actorById("guru-mapel")!) });
  // Math of Grade 1 Beta has a second teacher, to see a subject with several teachers on the Subjects tab of a class.
  assignments.push({ class_id: beta.class_id, role: "SUBJECT_TEACHER", subject: "Math", subject_id: subjectId("Math"), subject_name: "Math", subject_pillar: pillarOf("Math"), workforce_member: member(actorById("guru-math")!) });

  const supports: CentralSupportRow[] = SUPPORT_PLAN.flatMap((plan) => {
    const klass = classes.find((item) => item.key === plan.class)!;
    const inClass = students.filter((student) => student.current_class_id === klass.class_id);
    return plan.positions.map((position) => ({ student_id: inClass[position]!.id, role: "SPECIAL_ED" as const, workforce_member: member(actorById(plan.teacher)!) }));
  });

  // The subjects of each grade, with the electives of MANY_SUBJECTS. Held by Homeroom is one value for a subject in every grade: the homeroom teachers hold
  // every subject no subject teacher of the dev stack teaches; a taught one in a class without its teacher falls to the homeroom teacher anyway.
  const taught = new Set(assignments.map((row) => row.subject_name).filter((name) => name !== null));
  const gradeSubjects: CentralGradeSubjectRow[] = Object.values(GRADES).flatMap((grade) =>
    [...grade.subjects, ...ELECTIVES].map((name) => ({ grade_id: grade.id, grade_name: grade.name, subject_id: subjectId(name), subject_name: name, subject_pillar: pillarOf(name), subject_homeroom_held: !taught.has(name) })),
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
  // Central's religion list, read with its own scope.
  religions(): CentralReligionRow[] {
    return this.data.students.map((student, index) => {
      const religion = RELIGION_TURNS[index % RELIGION_TURNS.length]!;
      return { student_id: student.id, religion, religion_other: religion === "OTHER" ? "Kejawen" : null };
    });
  }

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
