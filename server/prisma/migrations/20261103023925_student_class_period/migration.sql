-- CreateTable
CREATE TABLE "student_class_periods" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "from_date" DATE,
    "to_date" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_class_periods_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "student_class_periods_class_id_from_date_to_date_idx" ON "student_class_periods"("class_id", "from_date", "to_date");

-- CreateIndex
CREATE INDEX "student_class_periods_student_id_idx" ON "student_class_periods"("student_id");

-- AddForeignKey
ALTER TABLE "student_class_periods" ADD CONSTRAINT "student_class_periods_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_class_periods" ADD CONSTRAINT "student_class_periods_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Students already in a class start with one open period that has no start date: they are taken to have been
-- there all along, as before. From now on the student sync keeps the periods.
INSERT INTO "student_class_periods" ("id", "student_id", "class_id", "from_date", "to_date", "created_at", "updated_at")
SELECT gen_random_uuid(), "id", "class_id", NULL, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "students"
WHERE "is_active" AND "class_id" IS NOT NULL;
