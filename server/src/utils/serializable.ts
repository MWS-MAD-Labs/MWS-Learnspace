import { ResponseError } from "../error/response-error";
import { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";

const SERIALIZATION_FAILURE = "P2034";
const WRITE_CONFLICT = "TransactionWriteConflict";

// A Serializable transaction that lost to another. A conflict found at COMMIT comes from the pg adapter unwrapped, so both forms count.
export function isSerializationFailure(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) return error.code === SERIALIZATION_FAILURE;
  if (!(error instanceof Error) || error.name !== "DriverAdapterError") return false;
  const cause = (error as Error & { cause?: { kind?: unknown } }).cause;
  return typeof cause === "object" && cause !== null && cause.kind === WRITE_CONFLICT;
}

// Serializable, so of two writes that would both break a rule only one wins; the other is told to reload.
export async function serializableWrite<T>(work: (tx: Prisma.TransactionClient) => Promise<T>, conflictMessage: string): Promise<T> {
  try {
    return await prismaClient.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (isSerializationFailure(error)) throw new ResponseError(409, conflictMessage);
    throw error;
  }
}
