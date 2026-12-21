import { describe, expect, it } from "bun:test";
import { trustedOrigins, web } from "../application/web";
import { env } from "../lib/env";

const postForm = (origin: string) => web.request("/api/classes/none/monthly-reports/2026-11/students/none/photos", { method: "POST", headers: { origin }, body: new FormData() });

describe("the origins allowed to send forms", () => {
  it("always include the app's own origin, even when CORS_ORIGINS leaves it out or is empty", () => {
    expect(trustedOrigins("https://other.example", "https://app.example/learnspace")).toEqual(["https://other.example", "https://app.example"]);
    expect(trustedOrigins("", "http://localhost:3020")).toEqual(["http://localhost:5181", "http://localhost:3020"]);
    expect(trustedOrigins("https://app.example, https://app.example", "https://app.example/learnspace")).toEqual(["https://app.example"]);
  });

  it("let a form from the app through and refuse one from another site", async () => {
    expect((await postForm(new URL(env.APP_BASE_URL).origin)).status).not.toBe(403);
    expect((await postForm("https://evil.example")).status).toBe(403);
  });
});
