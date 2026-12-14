-- The portal is open whenever it is switched on, unless the school chooses periods. Every portal starts open.
CREATE TYPE "GuardianAccessMode" AS ENUM ('ALWAYS', 'PERIODS');
ALTER TABLE "guardian_portal_settings" ADD COLUMN "access_mode" "GuardianAccessMode" NOT NULL DEFAULT 'ALWAYS';
