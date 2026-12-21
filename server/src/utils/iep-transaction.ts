import { IepErrorMessage } from "../constants/iep";
import { Prisma } from "../generated/prisma/client";
import { serializableWrite } from "./serializable";

// Serializable, so two people changing one IEP never both win: the second is told to reload.
export const serializable = <T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> => serializableWrite(work, IepErrorMessage.VERSION_CONFLICT);
