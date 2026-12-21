import { describe, expect, it } from "bun:test";
import { centralOrigin } from "../lib/env";

describe("the address of Central", () => {
  it("is the origin, with or without /api/internal and a trailing slash", () => {
    for (const value of ["http://localhost:3000", "http://localhost:3000/", "http://localhost:3000/api/internal", "http://localhost:3000/api/internal/"]) {
      expect(centralOrigin(value)).toBe("http://localhost:3000");
    }
  });
});
