// A local stand-in for Hub and Central, so every UAT actor can sign in without a Google account.
export const DEV_STACK_HOST = "127.0.0.1";
export const DEV_STACK_PORT = 3999;

// The token Learnspace sends to the fake Central. It is a placeholder, never a real credential.
export const DEV_STACK_TOKEN = "dev-stack-token";

// Same as HUB_ACCESS_COOKIE_NAME in server/.env.uat.example.
export const ACCESS_COOKIE = "hub_at";
// Stands in for Hub's refresh cookie: who is signed in, so a refresh can issue a new access cookie.
export const ACTOR_COOKIE = "dev_actor";
export const ACCESS_TTL_SECONDS = 300;
export const ACTOR_TTL_SECONDS = 8 * 60 * 60;

export const HUB_ISSUER = "mws-hub";
export const HUB_AUDIENCE = "mws-apps";
export const KEY_ID = "dev-stack-key";
export const KEY_FILE = ".dev-stack/keys.json";

export const APPLICATION_ID = "learnspace";
export const ORGANIZATION_ID = "dev-organization";

// Where the picker sends a person after sign-in when nothing says otherwise.
export const DEFAULT_RETURN = "http://localhost:5181/";

export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 100;

export enum StackPath {
  HOME = "/",
  JWKS = "/.well-known/jwks.json",
  LOGIN = "/login",
  LOGOUT = "/logout",
  REFRESH = "/auth/refresh",
  RESTORE = "/auth/restore",
  SCENARIOS = "/scenarios",
  ENTITLEMENT = "/api/internal/application-entitlements/lookup",
  EMPLOYEE = "/api/internal/employees/lookup",
  ACADEMIC_YEARS = "/api/internal/academic-years",
  CLASSES = "/api/internal/classes",
  ASSIGNMENTS = "/api/internal/class-teacher-assignments",
  GRADE_SUBJECTS = "/api/internal/grade-subjects",
  STUDENTS = "/api/internal/students",
  SPECIAL_EDUCATION = "/api/internal/students/special-education",
  GUARDIANS = "/api/internal/students/guardians",
  RELIGIONS = "/api/internal/students/religions",
  SUPPORTS = "/api/internal/student-support-assignments",
  IEP_CATALOG = "/api/internal/iep-catalog",
  PC_ROOMS = "/api/internal/pc-activity-rooms",
  PC_PLACEMENTS = "/api/internal/pc-assignments",
}

export enum Scenario {
  MOVE_STUDENT = "move-student",
  REMOVE_STUDENT = "remove-student",
  ADD_STUDENT = "add-student",
  MOVE_SUPPORT = "move-support",
  REVOKE_RECORD = "revoke-record",
  RESET = "reset",
}
