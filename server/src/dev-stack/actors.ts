import { Permission } from "../permissions";

// The units of the fake school. The keys are what actors and classes point at.
export enum UnitKey {
  KINDERGARTEN = "kindergarten",
  ELEMENTARY = "elementary",
  JUNIOR_HIGH = "junior-high",
}

export type DevActor = {
  // The letter used in docs/uat.md, or a short name for the extra teachers.
  code: string;
  id: string;
  name: string;
  email: string;
  personId: string;
  role: string;
  permissions: readonly Permission[];
  unit: UnitKey;
  // False for the person who must be turned away: Central has no Learnspace access for them.
  entitled: boolean;
  covers: string;
};

const personId = (n: number) => `d3a10000-0000-4000-8000-${String(n).padStart(12, "0")}`;

type Spec = Omit<DevActor, "personId" | "email" | "permissions"> & { n: number; permissions: readonly Permission[] };

const spec = (value: Spec): DevActor => {
  const { n, permissions, ...rest } = value;
  return { ...rest, personId: personId(n), email: `${rest.id}@dev.local`, permissions: [Permission.USE, ...permissions] };
};

export const DEV_ACTORS: readonly DevActor[] = [
  spec({ n: 1, code: "A", id: "guru-mapel", name: "Guru Mapel", role: "Subject Teacher", permissions: [Permission.REPORT_READ, Permission.REPORT_WRITE], unit: UnitKey.ELEMENTARY, entitled: true, covers: "UAT-02, 03, 15, Bahasa Indonesia of Grade 1 Alpha" }),
  spec({ n: 2, code: "B", id: "wali-kelas", name: "Wali Kelas", role: "Homeroom Teacher", permissions: [Permission.ATTENDANCE_RECORD, Permission.MTSS_READ, Permission.MTSS_WRITE, Permission.REPORT_READ, Permission.REPORT_WRITE], unit: UnitKey.ELEMENTARY, entitled: true, covers: "UAT-06 to 11, 25, MTSS, class reports" }),
  spec({
    n: 3,
    code: "C",
    id: "guru-se",
    name: "Guru SE",
    role: "Special Education Teacher",
    permissions: [Permission.ATTENDANCE_RECORD, Permission.OBSERVATION_READ, Permission.OBSERVATION_RECORD, Permission.IEP_READ, Permission.IEP_WRITE, Permission.MTSS_READ, Permission.MTSS_WRITE],
    unit: UnitKey.ELEMENTARY,
    entitled: true,
    covers: "UAT-14, 32, IEP, MTSS",
  }),
  spec({
    n: 4,
    code: "D",
    id: "kepala-sekolah",
    name: "Kepala Sekolah",
    role: "Principal",
    permissions: [Permission.STUDENTS_READ_ALL, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_APPROVE, Permission.DIRECTORY_READ, Permission.IEP_READ, Permission.IEP_APPROVE, Permission.MTSS_READ, Permission.MTSS_MANAGE, Permission.REPORT_READ, Permission.REPORT_APPROVE],
    unit: UnitKey.ELEMENTARY,
    entitled: true,
    covers: "UAT-16 to 19, 26, 29, 12, 13",
  }),
  spec({ n: 5, code: "E", id: "admin-absensi", name: "Admin Absensi", role: "Attendance Admin", permissions: [Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE], unit: UnitKey.ELEMENTARY, entitled: true, covers: "UAT-12 (mengajukan), 20, 21, 36" }),
  spec({ n: 6, code: "F", id: "auditor", name: "Auditor", role: "Auditor", permissions: [Permission.AUDIT_READ], unit: UnitKey.ELEMENTARY, entitled: true, covers: "UAT-24, 34" }),
  spec({ n: 7, code: "G", id: "tanpa-akses", name: "Tanpa Akses", role: "No Learnspace Role", permissions: [], unit: UnitKey.ELEMENTARY, entitled: false, covers: "UAT-01, 02" }),
  spec({
    n: 8,
    code: "H",
    id: "kepala-unit-tk",
    name: "Kepala Unit TK",
    role: "Unit Principal",
    permissions: [Permission.STUDENTS_READ_ALL, Permission.ATTENDANCE_READ],
    unit: UnitKey.KINDERGARTEN,
    entitled: true,
    covers: "UAT-29",
  }),
  spec({ n: 9, code: "I", id: "koordinator-se", name: "Koordinator SE", role: "SE Coordinator", permissions: [Permission.STUDENTS_READ_ALL, Permission.OBSERVATION_READ, Permission.OBSERVATION_MANAGE, Permission.IEP_READ, Permission.IEP_MANAGE, Permission.IEP_CALENDAR, Permission.MTSS_READ, Permission.MTSS_MANAGE, Permission.REPORT_READ, Permission.REPORT_MANAGE], unit: UnitKey.ELEMENTARY, entitled: true, covers: "UAT-30, 31, 33, IEP, class reports" }),
  spec({ n: 10, code: "J", id: "guru-se-dua", name: "Guru SE 2", role: "Special Education Teacher", permissions: [Permission.OBSERVATION_READ, Permission.OBSERVATION_RECORD, Permission.IEP_READ, Permission.IEP_WRITE], unit: UnitKey.ELEMENTARY, entitled: true, covers: "UAT-32, 33, IEP" }),
  spec({ n: 11, code: "K", id: "super-admin", name: "Super Admin", role: "Super Admin", permissions: Object.values(Permission).filter((key) => key !== Permission.USE), unit: UnitKey.ELEMENTARY, entitled: true, covers: "Menjelajah semua menu" }),
  spec({
    n: 12,
    code: "L",
    id: "direktur-yayasan",
    name: "Direktur Yayasan",
    role: "Director",
    permissions: [Permission.STUDENTS_READ_ALL, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_APPROVE, Permission.IEP_READ, Permission.IEP_APPROVE, Permission.DIRECTORY_READ, Permission.SCOPE_ORGANIZATION],
    unit: UnitKey.ELEMENTARY,
    entitled: true,
    covers: "UAT-29 (semua unit), laporan IEP tahap direktur",
  }),
  // The principal of Kindergarten: reviews and signs off the class reports of that unit.
  spec({ n: 13, code: "M", id: "kepala-sekolah-tk", name: "Kepala Sekolah TK", role: "Principal", permissions: [Permission.STUDENTS_READ_ALL, Permission.REPORT_READ, Permission.REPORT_REVIEW, Permission.REPORT_APPROVE], unit: UnitKey.KINDERGARTEN, entitled: true, covers: "Review Phases Kindergarten" }),
  // Teachers of other classes: they own the attendance of those classes in the seed, and can sign in too.
  spec({ n: 21, code: "T-TK", id: "guru-tk", name: "Guru TK Rina", role: "Homeroom Teacher", permissions: [Permission.ATTENDANCE_RECORD, Permission.REPORT_READ, Permission.REPORT_WRITE, Permission.MTSS_READ, Permission.MTSS_WRITE], unit: UnitKey.KINDERGARTEN, entitled: true, covers: "Kelas TK, MTSS, class reports" }),
  spec({ n: 22, code: "T-1B", id: "guru-1b", name: "Guru 1B Budi", role: "Homeroom Teacher", permissions: [Permission.ATTENDANCE_RECORD], unit: UnitKey.ELEMENTARY, entitled: true, covers: "Grade 1 Beta" }),
  spec({ n: 23, code: "T-2A", id: "guru-2a", name: "Guru 2A Dewi", role: "Homeroom Teacher", permissions: [Permission.ATTENDANCE_RECORD], unit: UnitKey.ELEMENTARY, entitled: true, covers: "Grade 2 Alpha" }),
  spec({ n: 24, code: "T-7A", id: "guru-7a", name: "Guru 7A Eko", role: "Homeroom Teacher", permissions: [Permission.ATTENDANCE_RECORD], unit: UnitKey.JUNIOR_HIGH, entitled: true, covers: "Grade 7 Alpha" }),
  spec({ n: 31, code: "T-3A", id: "guru-3a", name: "Guru 3A Fitri", role: "Homeroom Teacher", permissions: [Permission.ATTENDANCE_RECORD], unit: UnitKey.ELEMENTARY, entitled: true, covers: "Grade 3 Alpha" }),
  spec({ n: 32, code: "T-4A", id: "guru-4a", name: "Guru 4A Gilang", role: "Homeroom Teacher", permissions: [Permission.ATTENDANCE_RECORD], unit: UnitKey.ELEMENTARY, entitled: true, covers: "Grade 4 Alpha" }),
  spec({ n: 33, code: "T-5A", id: "guru-5a", name: "Guru 5A Hesti", role: "Homeroom Teacher", permissions: [Permission.ATTENDANCE_RECORD], unit: UnitKey.ELEMENTARY, entitled: true, covers: "Grade 5 Alpha" }),
  spec({ n: 34, code: "T-6A", id: "guru-6a", name: "Guru 6A Irfan", role: "Homeroom Teacher", permissions: [Permission.ATTENDANCE_RECORD], unit: UnitKey.ELEMENTARY, entitled: true, covers: "Grade 6 Alpha" }),
  spec({ n: 35, code: "T-8A", id: "guru-8a", name: "Guru 8A Joko", role: "Homeroom Teacher", permissions: [Permission.ATTENDANCE_RECORD], unit: UnitKey.JUNIOR_HIGH, entitled: true, covers: "Grade 8 Alpha" }),
  spec({ n: 36, code: "T-9A", id: "guru-9a", name: "Guru 9A Kartika", role: "Homeroom Teacher", permissions: [Permission.ATTENDANCE_RECORD], unit: UnitKey.JUNIOR_HIGH, entitled: true, covers: "Grade 9 Alpha" }),
  spec({ n: 26, code: "T-EN", id: "guru-english", name: "Guru English Rina", role: "Subject Teacher", permissions: [Permission.REPORT_READ, Permission.REPORT_WRITE], unit: UnitKey.ELEMENTARY, entitled: true, covers: "English of Grade 1 Alpha" }),
  spec({ n: 27, code: "T-MA", id: "guru-math", name: "Guru Math Dimas", role: "Subject Teacher", permissions: [Permission.REPORT_READ, Permission.REPORT_WRITE], unit: UnitKey.ELEMENTARY, entitled: true, covers: "Math of Grade 1 Alpha" }),
  // Subject teachers of the other units, and one who is put in no class or subject yet, to try the warning of Central and the first sign in of a new teacher.
  spec({ n: 28, code: "T-NEW", id: "guru-mapel-baru", name: "Guru Mapel Baru", role: "Subject Teacher", permissions: [Permission.REPORT_READ, Permission.REPORT_WRITE], unit: UnitKey.ELEMENTARY, entitled: true, covers: "Guru mapel tanpa kelas atau mapel" }),
  spec({ n: 29, code: "T-MTK", id: "guru-mapel-tk", name: "Guru Mapel TK Ayu", role: "Subject Teacher", permissions: [Permission.REPORT_READ, Permission.REPORT_WRITE], unit: UnitKey.KINDERGARTEN, entitled: true, covers: "Literacy of Kindergarten A1" }),
  spec({ n: 30, code: "T-MSM", id: "guru-mapel-smp", name: "Guru Mapel SMP Bayu", role: "Subject Teacher", permissions: [Permission.REPORT_READ, Permission.REPORT_WRITE], unit: UnitKey.JUNIOR_HIGH, entitled: true, covers: "Math of Grade 7 Alpha" }),
  spec({ n: 25, code: "T-1S", id: "guru-pendamping", name: "Guru Pendamping Sari", role: "Supporting Homeroom Teacher", permissions: [Permission.ATTENDANCE_RECORD], unit: UnitKey.ELEMENTARY, entitled: true, covers: "Wali pendamping Grade 1 Alpha" }),
];

export const actorById = (id: string) => DEV_ACTORS.find((actor) => actor.id === id);
export const actorByPerson = (person: string) => DEV_ACTORS.find((actor) => actor.personId === person);
