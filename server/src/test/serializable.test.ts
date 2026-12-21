import { describe, expect, it } from "bun:test";
import { ResponseError } from "../error/response-error";
import { Prisma } from "../generated/prisma/client";
import { isSerializationFailure, serializableWrite } from "../utils/serializable";

// The error the pg adapter throws when a conflict is found at COMMIT.
const adapterError = (kind: string) => Object.assign(new Error("write conflict"), { name: "DriverAdapterError", cause: { kind } });
const known = (code: string) => new Prisma.PrismaClientKnownRequestError("conflict", { code, clientVersion: "test" });

describe("a Serializable write that lost to another", () => {
  it("is told by both forms Prisma gives it, and by nothing else", () => {
    expect(isSerializationFailure(known("P2034"))).toBe(true);
    expect(isSerializationFailure(adapterError("TransactionWriteConflict"))).toBe(true);
    expect(isSerializationFailure(known("P2002"))).toBe(false);
    expect(isSerializationFailure(adapterError("UniqueConstraintViolation"))).toBe(false);
    expect(isSerializationFailure(new Error("boom"))).toBe(false);
    expect(isSerializationFailure("P2034")).toBe(false);
  });

  it("answers 409 with the message of the caller, and lets any other error through", async () => {
    const conflict = await serializableWrite(async () => { throw adapterError("TransactionWriteConflict"); }, "Reload").catch((error) => error);
    expect(conflict).toBeInstanceOf(ResponseError);
    expect([conflict.status, conflict.message]).toEqual([409, "Reload"]);
    const other = new Error("boom");
    expect(await serializableWrite(async () => { throw other; }, "Reload").catch((error) => error)).toBe(other);
    expect(await serializableWrite(async () => 7, "Reload")).toBe(7);
  });
});
