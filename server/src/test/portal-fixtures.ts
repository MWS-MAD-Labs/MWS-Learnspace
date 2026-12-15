import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { GuardianAccessMode } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { addDays, parseIsoDate, todayIn } from "../utils/date";
import { TEST_RUN_ID } from "./test-utils";

const PERIOD_NAME = `${TEST_RUN_ID}-portal-period`;
const OWNER_SUFFIX = "-portal-fixture-owner";
const OWNER_PERSON = `${TEST_RUN_ID}${OWNER_SUFFIX}`;

// A test that signs a guardian in needs the portal open: a period around today opens it whichever way the school chose.
export async function openPortalToday(over: { opensOn?: string; closesOn?: string; deadline?: string; name?: string } = {}) {
  const today = todayIn(SCHOOL_TIME_ZONE);
  const owner =
    (await prismaClient.user.findFirst({ where: { central_person_id: OWNER_PERSON } })) ??
    (await prismaClient.user.create({ data: { central_person_id: OWNER_PERSON, email: `${OWNER_PERSON}@test.local`, role: "t", permissions: [], entitlement_version: 1, last_login_at: new Date() } }));
  await prismaClient.guardianAccessPeriod.deleteMany({ where: { created_by_id: owner.id } });
  const opensOn = over.opensOn ?? addDays(today, -1);
  return prismaClient.guardianAccessPeriod.create({
    data: {
      name: over.name ?? PERIOD_NAME,
      opens_on: parseIsoDate(opensOn),
      closes_on: parseIsoDate(over.closesOn ?? addDays(today, 1)),
      fill_deadline: parseIsoDate(over.deadline ?? addDays(opensOn, -2)),
      created_by_id: owner.id,
    },
  });
}

// Closes the portal: the school chooses periods and has none. The periods a run that stopped early left behind go too, or they would keep it open.
// A test that needs it always open sets that itself.
export async function closePortalFixture() {
  await prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data: { access_mode: GuardianAccessMode.PERIODS } });
  const owners = { central_person_id: { endsWith: OWNER_SUFFIX } };
  await prismaClient.guardianAccessPeriod.deleteMany({ where: { created_by: owners } });
  await prismaClient.user.deleteMany({ where: owners });
}
