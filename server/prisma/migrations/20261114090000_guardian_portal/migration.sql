-- CreateEnum
CREATE TYPE "PortalDay" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

-- CreateTable
CREATE TABLE "guardian_portal_settings" (
    "id" TEXT NOT NULL,
    "is_open" BOOLEAN NOT NULL DEFAULT true,
    "open_minute" INTEGER NOT NULL DEFAULT 0,
    "close_minute" INTEGER NOT NULL DEFAULT 1439,
    "days" "PortalDay"[],
    "report_days" INTEGER,
    "session_hours" INTEGER NOT NULL DEFAULT 168,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guardian_portal_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guardian_portal_changes" (
    "id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guardian_portal_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "guardian_portal_changes_created_at_idx" ON "guardian_portal_changes"("created_at");

-- AddForeignKey
ALTER TABLE "guardian_portal_changes" ADD CONSTRAINT "guardian_portal_changes_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The portal starts as it has always been: open all day, every day, with no limit on reading.
INSERT INTO "guardian_portal_settings" ("id", "days") VALUES ('default', ARRAY['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']::"PortalDay"[]);
