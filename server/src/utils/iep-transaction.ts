import { IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";

const SERIALIZATION_FAILURE = "P2034";

// Serializable, so two people changing one IEP never both win: the second is told to reload.
export async function serializable<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  try {
    return await prismaClient.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === SERIALIZATION_FAILURE) {
      throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
    }
    throw error;
  }
}
