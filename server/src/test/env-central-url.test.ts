import { describe, expect, it } from "bun:test";
import { centralInternalUrl, centralOrigin } from "../lib/env";

describe("the address of Central", () => {
  const forms = ["http://localhost:3000", "http://localhost:3000/", "http://localhost:3000/api/internal", "http://localhost:3000/api/internal/"];

  it("is kept as the internal API address, whether it is written with /api/internal or as an origin", () => {
    for (const value of forms) expect(centralInternalUrl(value)).toBe("http://localhost:3000/api/internal");
  });

  it("gives the origin to the client that adds /api/internal itself", () => {
    for (const value of forms) expect(centralOrigin(value)).toBe("http://localhost:3000");
  });
});
