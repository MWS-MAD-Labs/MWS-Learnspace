-- CreateTable
CREATE TABLE "students" (
    "id" UUID NOT NULL,
    "central_id" VARCHAR(64) NOT NULL,
    "central_person_id" VARCHAR(64) NOT NULL,
    "nis" VARCHAR(30),
    "full_name" VARCHAR(150) NOT NULL,
    "nick_name" VARCHAR(50) NOT NULL,
    "class_id" UUID,
    "grade_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "synced_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "students_central_id_key" ON "students"("central_id");

-- CreateIndex
CREATE UNIQUE INDEX "students_central_person_id_key" ON "students"("central_person_id");

-- CreateIndex
CREATE INDEX "students_class_id_is_active_idx" ON "students"("class_id", "is_active");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE SET NULL ON UPDATE CASCADE;
