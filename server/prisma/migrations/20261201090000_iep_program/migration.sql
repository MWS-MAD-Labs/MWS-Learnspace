-- CreateEnum
CREATE TYPE "IepProgramStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED');

-- CreateEnum
CREATE TYPE "IepCatalogKind" AS ENUM ('PLACEMENT', 'SUBJECT', 'PERFORMANCE_AREA', 'ACCOMMODATION_INSTRUCTIONAL', 'ACCOMMODATION_ENVIRONMENT', 'ACCOMMODATION_ASSESSMENT', 'EVALUATION_METHOD', 'PARENT_COMMUNICATION', 'NON_ACADEMIC_SERVICE');

-- CreateEnum
CREATE TYPE "IepProgramAction" AS ENUM ('CREATED', 'SECTION_SAVED', 'SUBMITTED', 'RETURNED', 'APPROVED', 'REOPENED');

-- CreateTable
CREATE TABLE "iep_programs" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "semester_id" UUID NOT NULL,
    "status" "IepProgramStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "content" JSONB NOT NULL,
    "created_by_id" UUID NOT NULL,
    "submitted_at" TIMESTAMP(3),
    "approved_at" TIMESTAMP(3),
    "approved_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iep_programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iep_program_changes" (
    "id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "action" "IepProgramAction" NOT NULL,
    "section" VARCHAR(40),
    "reason" VARCHAR(500),
    "changed_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_program_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iep_catalog_items" (
    "id" UUID NOT NULL,
    "kind" "IepCatalogKind" NOT NULL,
    "label" VARCHAR(200) NOT NULL,
    "label_key" VARCHAR(200) NOT NULL,
    "position" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iep_catalog_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "iep_programs_student_id_semester_id_status_idx" ON "iep_programs"("student_id", "semester_id", "status");

-- CreateIndex
CREATE INDEX "iep_program_changes_program_id_created_at_idx" ON "iep_program_changes"("program_id", "created_at");

-- CreateIndex
CREATE INDEX "iep_catalog_items_kind_is_active_position_idx" ON "iep_catalog_items"("kind", "is_active", "position");

-- CreateIndex
CREATE UNIQUE INDEX "iep_catalog_items_kind_label_key_key" ON "iep_catalog_items"("kind", "label_key");

-- AddForeignKey
ALTER TABLE "iep_programs" ADD CONSTRAINT "iep_programs_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_programs" ADD CONSTRAINT "iep_programs_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_programs" ADD CONSTRAINT "iep_programs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_programs" ADD CONSTRAINT "iep_programs_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_program_changes" ADD CONSTRAINT "iep_program_changes_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "iep_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_program_changes" ADD CONSTRAINT "iep_program_changes_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_catalog_items" ADD CONSTRAINT "iep_catalog_items_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The lists that come with the system, from the school's IEP of a semester.
INSERT INTO "iep_catalog_items" ("id", "kind", "label", "label_key", "position", "is_active", "version", "created_at", "updated_at") VALUES
  (gen_random_uuid(), 'PLACEMENT', 'Kelas Reguler dengan dukungan tak langsung', lower('Kelas Reguler dengan dukungan tak langsung'), 1, true, 1, now(), now()),
  (gen_random_uuid(), 'PLACEMENT', 'Kelas Reguler dengan bantuan guru pembimbing', lower('Kelas Reguler dengan bantuan guru pembimbing'), 2, true, 1, now(), now()),
  (gen_random_uuid(), 'PLACEMENT', 'Kelas Reguler dengan bantuan penarikan ke pusat sumber', lower('Kelas Reguler dengan bantuan penarikan ke pusat sumber'), 3, true, 1, now(), now()),
  (gen_random_uuid(), 'PLACEMENT', 'Kelas khusus dengan integrasi sebagian', lower('Kelas khusus dengan integrasi sebagian'), 4, true, 1, now(), now()),
  (gen_random_uuid(), 'PLACEMENT', 'Kelas khusus penuh', lower('Kelas khusus penuh'), 5, true, 1, now(), now()),
  (gen_random_uuid(), 'SUBJECT', 'Matematika', lower('Matematika'), 1, true, 1, now(), now()),
  (gen_random_uuid(), 'SUBJECT', 'Science', lower('Science'), 2, true, 1, now(), now()),
  (gen_random_uuid(), 'SUBJECT', 'Bahasa Inggris', lower('Bahasa Inggris'), 3, true, 1, now(), now()),
  (gen_random_uuid(), 'SUBJECT', 'Bahasa Indonesia', lower('Bahasa Indonesia'), 4, true, 1, now(), now()),
  (gen_random_uuid(), 'SUBJECT', 'Olahraga', lower('Olahraga'), 5, true, 1, now(), now()),
  (gen_random_uuid(), 'SUBJECT', 'Makerspace', lower('Makerspace'), 6, true, 1, now(), now()),
  (gen_random_uuid(), 'SUBJECT', 'Agama Islam', lower('Agama Islam'), 7, true, 1, now(), now()),
  (gen_random_uuid(), 'PERFORMANCE_AREA', 'Area Menulis dan Visual', lower('Area Menulis dan Visual'), 1, true, 1, now(), now()),
  (gen_random_uuid(), 'PERFORMANCE_AREA', 'Area Membaca', lower('Area Membaca'), 2, true, 1, now(), now()),
  (gen_random_uuid(), 'PERFORMANCE_AREA', 'Area Sosial-Komunikasi', lower('Area Sosial-Komunikasi'), 3, true, 1, now(), now()),
  (gen_random_uuid(), 'PERFORMANCE_AREA', 'Area Kognitif', lower('Area Kognitif'), 4, true, 1, now(), now()),
  (gen_random_uuid(), 'PERFORMANCE_AREA', 'Area Regulasi Fokus & Interaksi Sosial', lower('Area Regulasi Fokus & Interaksi Sosial'), 5, true, 1, now(), now()),
  (gen_random_uuid(), 'PERFORMANCE_AREA', 'Area Keterampilan Menulis & Bercerita', lower('Area Keterampilan Menulis & Bercerita'), 6, true, 1, now(), now()),
  (gen_random_uuid(), 'PERFORMANCE_AREA', 'Area Kosakata Bahasa (Inggris & Indonesia)', lower('Area Kosakata Bahasa (Inggris & Indonesia)'), 7, true, 1, now(), now()),
  (gen_random_uuid(), 'PERFORMANCE_AREA', 'Area Organisasi & Perencanaan Tugas', lower('Area Organisasi & Perencanaan Tugas'), 8, true, 1, now(), now()),
  (gen_random_uuid(), 'PERFORMANCE_AREA', 'Area Pemahaman Diri & Pendewasaan', lower('Area Pemahaman Diri & Pendewasaan'), 9, true, 1, now(), now()),
  (gen_random_uuid(), 'PERFORMANCE_AREA', 'Area Advokasi Diri', lower('Area Advokasi Diri'), 10, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_INSTRUCTIONAL', 'Penggunaan planner atau agenda harian yang dikelola dan diisi sendiri oleh siswa', lower('Penggunaan planner atau agenda harian yang dikelola dan diisi sendiri oleh siswa'), 1, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_INSTRUCTIONAL', 'Penerapan metode chunking, yaitu pemecahan tugas panjang menjadi beberapa sesi pendek', lower('Penerapan metode chunking, yaitu pemecahan tugas panjang menjadi beberapa sesi pendek'), 2, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_INSTRUCTIONAL', 'Penyediaan instruksi tertulis ringkas untuk tugas berinstruksi bertahap', lower('Penyediaan instruksi tertulis ringkas untuk tugas berinstruksi bertahap'), 3, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_INSTRUCTIONAL', 'Kewajiban melakukan self-editing dengan panduan COPS sebelum mengumpulkan tugas', lower('Kewajiban melakukan self-editing dengan panduan COPS sebelum mengumpulkan tugas'), 4, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_INSTRUCTIONAL', 'Pemodelan dan latihan peran untuk komunikasi asertif', lower('Pemodelan dan latihan peran untuk komunikasi asertif'), 5, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_INSTRUCTIONAL', 'Penyusunan dan pemanfaatan kamus pribadi (personal dictionary) milik siswa', lower('Penyusunan dan pemanfaatan kamus pribadi (personal dictionary) milik siswa'), 6, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_INSTRUCTIONAL', 'Penggunaan isyarat non verbal yang disepakati bersama siswa sebagai pengganti teguran verbal', lower('Penggunaan isyarat non verbal yang disepakati bersama siswa sebagai pengganti teguran verbal'), 7, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_INSTRUCTIONAL', 'Sesi refleksi dan evaluasi diri bersama guru secara berkala', lower('Sesi refleksi dan evaluasi diri bersama guru secara berkala'), 8, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_ENVIRONMENT', 'Penempatan tempat duduk yang disesuaikan Visual Planner', lower('Penempatan tempat duduk yang disesuaikan Visual Planner'), 1, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_ENVIRONMENT', 'Ruangan terpisah untuk sesi khusus', lower('Ruangan terpisah untuk sesi khusus'), 2, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_ENVIRONMENT', 'Guru pembimbing sebagai pemonitor akomodasi selama kegiatan pembelajaran di kelas', lower('Guru pembimbing sebagai pemonitor akomodasi selama kegiatan pembelajaran di kelas'), 3, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_ENVIRONMENT', 'Menyediakan calm corner, reading corner dan nature corner', lower('Menyediakan calm corner, reading corner dan nature corner'), 4, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_ASSESSMENT', 'Memberikan waktu yang lebih panjang (untuk self-editing)', lower('Memberikan waktu yang lebih panjang (untuk self-editing)'), 1, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_ASSESSMENT', 'Memberikan jeda dalam kegiatan sesuai dengan frekuensi', lower('Memberikan jeda dalam kegiatan sesuai dengan frekuensi'), 2, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_ASSESSMENT', 'Remedial', lower('Remedial'), 3, true, 1, now(), now()),
  (gen_random_uuid(), 'ACCOMMODATION_ASSESSMENT', 'Menyediakan metode penilaian berdasarkan dengan kemampuan siswa', lower('Menyediakan metode penilaian berdasarkan dengan kemampuan siswa'), 4, true, 1, now(), now()),
  (gen_random_uuid(), 'EVALUATION_METHOD', 'Portofolio', lower('Portofolio'), 1, true, 1, now(), now()),
  (gen_random_uuid(), 'EVALUATION_METHOD', 'Contoh Pekerjaan', lower('Contoh Pekerjaan'), 2, true, 1, now(), now()),
  (gen_random_uuid(), 'EVALUATION_METHOD', 'Informal', lower('Informal'), 3, true, 1, now(), now()),
  (gen_random_uuid(), 'EVALUATION_METHOD', 'Pengamatan', lower('Pengamatan'), 4, true, 1, now(), now()),
  (gen_random_uuid(), 'EVALUATION_METHOD', 'Berdasar Kurikulum', lower('Berdasar Kurikulum'), 5, true, 1, now(), now()),
  (gen_random_uuid(), 'EVALUATION_METHOD', 'Kriteria Khusus', lower('Kriteria Khusus'), 6, true, 1, now(), now()),
  (gen_random_uuid(), 'PARENT_COMMUNICATION', 'Telepon', lower('Telepon'), 1, true, 1, now(), now()),
  (gen_random_uuid(), 'PARENT_COMMUNICATION', 'Obrolan harian', lower('Obrolan harian'), 2, true, 1, now(), now()),
  (gen_random_uuid(), 'PARENT_COMMUNICATION', 'Laporan harian', lower('Laporan harian'), 3, true, 1, now(), now()),
  (gen_random_uuid(), 'PARENT_COMMUNICATION', 'Laporan bulanan', lower('Laporan bulanan'), 4, true, 1, now(), now()),
  (gen_random_uuid(), 'PARENT_COMMUNICATION', 'Laporan mingguan', lower('Laporan mingguan'), 5, true, 1, now(), now()),
  (gen_random_uuid(), 'NON_ACADEMIC_SERVICE', 'Resting (pemanfaatan waktu luang atau jeda)', lower('Resting (pemanfaatan waktu luang atau jeda)'), 1, true, 1, now(), now()),
  (gen_random_uuid(), 'NON_ACADEMIC_SERVICE', 'Komunikasi fungsional', lower('Komunikasi fungsional'), 2, true, 1, now(), now()),
  (gen_random_uuid(), 'NON_ACADEMIC_SERVICE', 'Motorik', lower('Motorik'), 3, true, 1, now(), now());
