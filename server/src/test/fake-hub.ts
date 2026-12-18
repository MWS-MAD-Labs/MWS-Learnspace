import { randomUUID, webcrypto } from "node:crypto";
import { HubSource } from "../constants/auth";
import { env } from "../lib/env";
import { Permission } from "../permissions";

// Local stand-in for the Hub (JWKS) and Central (entitlement lookup), so
// auth tests run real token verification and real HTTP calls.

type FakeResponse = { status: number; body?: unknown };

const KEY_ID = "test-key";
const ALGORITHM = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;
const KEY_PARAMS = { ...ALGORITHM, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };

const hubKeys = await webcrypto.subtle.generateKey(KEY_PARAMS, true, ["sign", "verify"]);
const foreignKeys = await webcrypto.subtle.generateKey(KEY_PARAMS, true, ["sign", "verify"]);
const publicJwk = await webcrypto.subtle.exportKey("jwk", hubKeys.publicKey);

const ACADEMIC_YEARS_PATH = "/api/internal/academic-years";
const EMPTY_LIST: FakeResponse = { status: 200, body: { success: true, data: [] } };

// Paged Central lists. raw replaces every page; totalItem fakes a list that changed mid-sync.
type FakeList = { items: unknown[]; raw?: FakeResponse; delayMs: number; totalItem?: number };
type FakeListOptions = { delayMs?: number; totalItem?: number };

const CLASSES_PATH = "/api/internal/classes";
const ASSIGNMENTS_PATH = "/api/internal/class-teacher-assignments";
const GRADE_SUBJECTS_PATH = "/api/internal/grade-subjects";
const STUDENTS_PATH = "/api/internal/students";
const SPECIAL_EDUCATION_PATH = "/api/internal/students/special-education";
const GUARDIANS_PATH = "/api/internal/students/guardians";
const RELIGIONS_PATH = "/api/internal/students/religions";
const SUPPORTS_PATH = "/api/internal/student-support-assignments";
const PC_ROOMS_PATH = "/api/internal/pc-activity-rooms";
const PC_PLACEMENTS_PATH = "/api/internal/pc-assignments";
const IEP_CATALOG_PATH = "/api/internal/iep-catalog";
const emptyList = (): FakeList => ({ items: [], delayMs: 0 });
const pagedLists = new Map<string, FakeList>([
  [CLASSES_PATH, emptyList()],
  [ASSIGNMENTS_PATH, emptyList()],
  [GRADE_SUBJECTS_PATH, emptyList()],
  [STUDENTS_PATH, emptyList()],
  [SPECIAL_EDUCATION_PATH, emptyList()],
  [GUARDIANS_PATH, emptyList()],
  [RELIGIONS_PATH, emptyList()],
  [SUPPORTS_PATH, emptyList()],
  [PC_ROOMS_PATH, emptyList()],
  [PC_PLACEMENTS_PATH, emptyList()],
  [IEP_CATALOG_PATH, emptyList()],
]);

function servePage(list: FakeList, url: URL): Promise<Response> {
  const page = Number(url.searchParams.get("page") ?? 1);
  const size = Number(url.searchParams.get("size") ?? 10);
  const response: FakeResponse = list.raw ?? {
    status: 200,
    body: {
      success: true,
      data: list.items.slice((page - 1) * size, page * size),
      paging: {
        size,
        current_page: page,
        total_page: Math.ceil(list.items.length / size),
        total_item: list.totalItem ?? list.items.length,
      },
    },
  };
  return Bun.sleep(list.delayMs).then(() =>
    typeof response.body === "string"
      ? new Response(response.body, { status: response.status })
      : Response.json(response.body ?? {}, { status: response.status }),
  );
}

const entitlementResponses = new Map<string, FakeResponse>();
// The health of a student by the id of the student in Central.
const healthResponses = new Map<string, FakeResponse>();
const HEALTH_PATH = /^\/api\/internal\/students\/([^/]+)\/health$/;
let academicYearsResponse: FakeResponse = EMPTY_LIST;
let academicYearsDelayMs = 0;
const entitlementHits = new Map<string, number>();
const employeeResponses = new Map<string, FakeResponse>();
const employeeHits = new Map<string, number>();

const port = Number(new URL(env.HUB_BASE_URL).port);
// CentralDataClient adds /api/internal to CENTRAL_API_BASE_URL.
const ENTITLEMENT_LOOKUP_PATH = "/api/internal/application-entitlements/lookup";
const EMPLOYEE_LOOKUP_PATH = "/api/internal/employees/lookup";

Bun.serve({
  port,
  fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/.well-known/jwks.json") {
      return Response.json({ keys: [{ ...publicJwk, kid: KEY_ID, alg: "RS256", use: "sig" }] });
    }

    if (url.pathname === ENTITLEMENT_LOOKUP_PATH) {
      if (request.headers.get("authorization") !== `Bearer ${env.CENTRAL_API_TOKEN}`) {
        return Response.json({ errors: "Unauthorized" }, { status: 401 });
      }
      const personId = url.searchParams.get("person_id") ?? "";
      entitlementHits.set(personId, (entitlementHits.get(personId) ?? 0) + 1);
      const response = entitlementResponses.get(personId) ?? { status: 404, body: { errors: "Not found" } };
      return Response.json(response.body ?? {}, { status: response.status });
    }

    if (url.pathname === EMPLOYEE_LOOKUP_PATH) {
      if (request.headers.get("authorization") !== `Bearer ${env.CENTRAL_API_TOKEN}`) {
        return Response.json({ errors: "Unauthorized" }, { status: 401 });
      }
      const personId = url.searchParams.get("person_id") ?? "";
      employeeHits.set(personId, (employeeHits.get(personId) ?? 0) + 1);
      const response = employeeResponses.get(personId) ?? { status: 404, body: { errors: "Not found" } };
      return Response.json(response.body ?? {}, { status: response.status });
    }

    if (url.pathname === ACADEMIC_YEARS_PATH) {
      if (request.headers.get("authorization") !== `Bearer ${env.CENTRAL_API_TOKEN}`) {
        return Response.json({ errors: "Unauthorized" }, { status: 401 });
      }
      const response = academicYearsResponse;
      return Bun.sleep(academicYearsDelayMs).then(() =>
        typeof response.body === "string"
          ? new Response(response.body, { status: response.status })
          : Response.json(response.body ?? {}, { status: response.status }),
      );
    }

    const health = HEALTH_PATH.exec(url.pathname);
    if (health) {
      if (request.headers.get("authorization") !== `Bearer ${env.CENTRAL_API_TOKEN}`) {
        return Response.json({ errors: "Unauthorized" }, { status: 401 });
      }
      const response = healthResponses.get(decodeURIComponent(health[1]!)) ?? { status: 404, body: { errors: "Not found" } };
      return Response.json(response.body ?? {}, { status: response.status });
    }

    const pagedList = pagedLists.get(url.pathname);
    if (pagedList) {
      if (request.headers.get("authorization") !== `Bearer ${env.CENTRAL_API_TOKEN}`) {
        return Response.json({ errors: "Unauthorized" }, { status: 401 });
      }
      return servePage(pagedList, url);
    }

    return new Response("Not found", { status: 404 });
  },
});

const base64Url = (data: string | ArrayBuffer) => Buffer.from(data as string).toString("base64url");

export type HubClaimsInput = {
  sub: string;
  email: string;
  source?: HubSource;
  aud?: string;
  iss?: string;
  expiresInSeconds?: number;
  signWithForeignKey?: boolean;
};

export async function signHubToken(input: HubClaimsInput): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: KEY_ID }));
  const payload = base64Url(
    JSON.stringify({
      iss: input.iss ?? "mws-hub",
      aud: input.aud ?? "mws-apps",
      sub: input.sub,
      email: input.email,
      source: input.source ?? HubSource.EMPLOYEE,
      tags: [],
      sid: randomUUID(),
      jti: randomUUID(),
      iat: now,
      exp: now + (input.expiresInSeconds ?? 600),
    }),
  );
  const key = input.signWithForeignKey ? foreignKeys.privateKey : hubKeys.privateKey;
  const signature = await webcrypto.subtle.sign(ALGORITHM, key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${Buffer.from(signature).toString("base64url")}`;
}

export async function hubCookie(input: HubClaimsInput) {
  return `${env.HUB_ACCESS_COOKIE_NAME}=${await signHubToken(input)}`;
}

export function entitlementFor(personId: string, overrides: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    person_id: personId,
    application_id: env.HUB_SSO_APP_ID,
    organization_id: env.CENTRAL_ORGANIZATION_ID,
    role: "TEACHER",
    permissions: [Permission.USE],
    version: 1,
    is_active: true,
    granted_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

export const FakeCentral = {
  respond(personId: string, response: FakeResponse) {
    entitlementResponses.set(personId, response);
  },
  grant(personId: string, overrides: Record<string, unknown> = {}) {
    entitlementResponses.set(personId, { status: 200, body: { data: entitlementFor(personId, overrides) } });
  },
  // The unit on the person's employee profile in Central. Without this call there is no employee.
  employeeUnit(personId: string, unitId: string, fullName = "Test Employee") {
    employeeResponses.set(personId, { status: 200, body: { success: true, data: { person_id: personId, unit_id: unitId, full_name: fullName } } });
  },
  employeeFails(personId: string, status = 500) {
    employeeResponses.set(personId, { status, body: { errors: "Failed" } });
  },
  employeeHits(personId: string) {
    return employeeHits.get(personId) ?? 0;
  },
  hits(personId: string) {
    return entitlementHits.get(personId) ?? 0;
  },
  academicYears(data: unknown[], delayMs = 0) {
    academicYearsResponse = { status: 200, body: { success: true, data } };
    academicYearsDelayMs = delayMs;
  },
  academicYearsRaw(response: FakeResponse) {
    academicYearsResponse = response;
    academicYearsDelayMs = 0;
  },
  resetAcademicYears() {
    academicYearsResponse = EMPTY_LIST;
    academicYearsDelayMs = 0;
  },
  classes(items: unknown[], options: FakeListOptions = {}) {
    pagedLists.set(CLASSES_PATH, { items, delayMs: options.delayMs ?? 0, totalItem: options.totalItem });
  },
  classesRaw(response: FakeResponse) {
    pagedLists.set(CLASSES_PATH, { ...emptyList(), raw: response });
  },
  assignments(items: unknown[], options: FakeListOptions = {}) {
    pagedLists.set(ASSIGNMENTS_PATH, { items, delayMs: options.delayMs ?? 0, totalItem: options.totalItem });
  },
  gradeSubjects(items: unknown[]) {
    pagedLists.set(GRADE_SUBJECTS_PATH, { items, delayMs: 0 });
  },
  gradeSubjectsRaw(response: FakeResponse) {
    pagedLists.set(GRADE_SUBJECTS_PATH, { ...emptyList(), raw: response });
  },
  assignmentsRaw(response: FakeResponse) {
    pagedLists.set(ASSIGNMENTS_PATH, { ...emptyList(), raw: response });
  },
  students(items: unknown[], options: FakeListOptions = {}) {
    pagedLists.set(STUDENTS_PATH, { items, delayMs: options.delayMs ?? 0, totalItem: options.totalItem });
  },
  studentsRaw(response: FakeResponse) {
    pagedLists.set(STUDENTS_PATH, { ...emptyList(), raw: response });
  },
  specialEducation(items: unknown[]) {
    pagedLists.set(SPECIAL_EDUCATION_PATH, { items, delayMs: 0 });
  },
  specialEducationRaw(response: FakeResponse) {
    pagedLists.set(SPECIAL_EDUCATION_PATH, { ...emptyList(), raw: response });
  },
  guardians(items: unknown[], options: FakeListOptions = {}) {
    pagedLists.set(GUARDIANS_PATH, { items, delayMs: options.delayMs ?? 0, totalItem: options.totalItem });
  },
  guardiansRaw(response: FakeResponse) {
    pagedLists.set(GUARDIANS_PATH, { ...emptyList(), raw: response });
  },
  religions(items: unknown[]) {
    pagedLists.set(RELIGIONS_PATH, { items, delayMs: 0 });
  },
  religionsRaw(response: FakeResponse) {
    pagedLists.set(RELIGIONS_PATH, { ...emptyList(), raw: response });
  },
  resetGuardians() {
    pagedLists.set(GUARDIANS_PATH, emptyList());
  },
  health(centralStudentId: string, response: FakeResponse) {
    healthResponses.set(centralStudentId, response);
  },
  resetHealth() {
    healthResponses.clear();
  },
  resetStudents() {
    pagedLists.set(STUDENTS_PATH, emptyList());
    pagedLists.set(SPECIAL_EDUCATION_PATH, emptyList());
    pagedLists.set(RELIGIONS_PATH, emptyList());
  },
  supports(items: unknown[], options: FakeListOptions = {}) {
    pagedLists.set(SUPPORTS_PATH, { items, delayMs: options.delayMs ?? 0, totalItem: options.totalItem });
  },
  supportsRaw(response: FakeResponse) {
    pagedLists.set(SUPPORTS_PATH, { ...emptyList(), raw: response });
  },
  resetSupports() {
    pagedLists.set(SUPPORTS_PATH, emptyList());
  },
  pc(rooms: unknown[], placements: unknown[]) {
    pagedLists.set(PC_ROOMS_PATH, { items: rooms, delayMs: 0 });
    pagedLists.set(PC_PLACEMENTS_PATH, { items: placements, delayMs: 0 });
  },
  iepCatalog(items: unknown[]) {
    pagedLists.set(IEP_CATALOG_PATH, { items, delayMs: 0 });
  },
  iepCatalogRaw(response: FakeResponse) {
    pagedLists.set(IEP_CATALOG_PATH, { items: [], raw: response, delayMs: 0 });
  },
  resetIepCatalog() {
    pagedLists.set(IEP_CATALOG_PATH, emptyList());
  },
  resetPc() {
    pagedLists.set(PC_ROOMS_PATH, emptyList());
    pagedLists.set(PC_PLACEMENTS_PATH, emptyList());
  },
  resetClasses() {
    pagedLists.set(CLASSES_PATH, emptyList());
    pagedLists.set(ASSIGNMENTS_PATH, emptyList());
    pagedLists.set(GRADE_SUBJECTS_PATH, emptyList());
  },
  forget(personId: string) {
    entitlementResponses.delete(personId);
    entitlementHits.delete(personId);
    employeeResponses.delete(personId);
    employeeHits.delete(personId);
  },
};
