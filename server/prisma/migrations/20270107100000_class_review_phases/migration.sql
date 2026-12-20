CREATE TABLE "class_review_phases" (
    "id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "kind" "ReviewKind" NOT NULL DEFAULT 'CLASS_REPORT',
    "position" INTEGER NOT NULL,
    "effective_from" DATE NOT NULL DEFAULT '2000-01-01',
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "class_review_phases_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "class_review_phase_reviewers" (
    "id" UUID NOT NULL,
    "phase_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "class_review_phase_reviewers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "class_review_phases_class_id_kind_effective_from_position_key" ON "class_review_phases"("class_id", "kind", "effective_from", "position");
CREATE UNIQUE INDEX "class_review_phase_reviewers_phase_id_user_id_key" ON "class_review_phase_reviewers"("phase_id", "user_id");
CREATE INDEX "class_review_phase_reviewers_user_id_idx" ON "class_review_phase_reviewers"("user_id");
ALTER TABLE "class_review_phases" ADD CONSTRAINT "class_review_phases_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_review_phase_reviewers" ADD CONSTRAINT "class_review_phase_reviewers_phase_id_fkey" FOREIGN KEY ("phase_id") REFERENCES "class_review_phases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_review_phase_reviewers" ADD CONSTRAINT "class_review_phase_reviewers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
