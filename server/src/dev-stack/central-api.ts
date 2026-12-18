import { APPLICATION_ID, DEFAULT_PAGE_SIZE, DEV_STACK_TOKEN, MAX_PAGE_SIZE, ORGANIZATION_ID, StackPath } from "./constants";
import type { DevWorld } from "./world";

const json = (value: unknown, status = 200) => Response.json(value, { status });
const notFound = () => json({ errors: "Not found" }, 404);

// One page of a list, as Central answers: the page, and how many pages and items there are in all.
function page(items: readonly unknown[], url: URL) {
  const size = Math.min(Math.max(Number(url.searchParams.get("size")) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const current = Math.max(Number(url.searchParams.get("page")) || 1, 1);
  return json({
    success: true,
    data: items.slice((current - 1) * size, current * size),
    paging: { size, current_page: current, total_page: Math.ceil(items.length / size), total_item: items.length },
  });
}

// The /api/internal endpoints Learnspace reads. Null for any other path.
export function handleCentral(request: Request, url: URL, world: DevWorld): Response | null {
  if (!url.pathname.startsWith("/api/internal/")) return null;
  if (request.headers.get("authorization") !== `Bearer ${DEV_STACK_TOKEN}`) return json({ errors: "Unauthorized" }, 401);

  const health = /^\/api\/internal\/students\/([^/]+)\/health$/.exec(url.pathname);
  if (health) return json({ success: true, data: world.health(decodeURIComponent(health[1]!)) });

  switch (url.pathname) {
    case StackPath.ENTITLEMENT: {
      const granted = world.entitlement(url.searchParams.get("person_id") ?? "");
      if (!granted || url.searchParams.get("application_id") !== APPLICATION_ID) return notFound();
      const now = new Date().toISOString();
      return json({
        success: true,
        data: {
          id: `dev-entitlement-${granted.actor.id}`,
          person_id: granted.actor.personId,
          application_id: APPLICATION_ID,
          organization_id: ORGANIZATION_ID,
          role: granted.actor.role,
          permissions: granted.permissions,
          version: 1,
          is_active: true,
          granted_at: now,
          updated_at: now,
        },
      });
    }
    case StackPath.EMPLOYEE: {
      const employee = world.employeeUnit(url.searchParams.get("person_id") ?? "");
      return employee ? json({ success: true, data: { person_id: url.searchParams.get("person_id"), ...employee } }) : notFound();
    }
    case StackPath.ACADEMIC_YEARS:
      return json({ success: true, data: world.years() });
    case StackPath.CLASSES:
      return page(world.classes(), url);
    case StackPath.ASSIGNMENTS:
      return page(world.assignments(), url);
    case StackPath.GRADE_SUBJECTS:
      return page(world.gradeSubjects(), url);
    case StackPath.IEP_CATALOG:
      return page(world.iepCatalog(), url);
    case StackPath.STUDENTS:
      return page(world.students(), url);
    case StackPath.GUARDIANS:
      return page(world.guardians(), url);
    case StackPath.RELIGIONS:
      return page(world.religions(), url);
    case StackPath.SPECIAL_EDUCATION:
      return page(world.specialEducation(), url);
    case StackPath.SUPPORTS:
      return page(world.supports(), url);
    // The dev world has no PC rooms yet.
    case StackPath.PC_ROOMS:
    case StackPath.PC_PLACEMENTS:
      return page([], url);
    default:
      return notFound();
  }
}
