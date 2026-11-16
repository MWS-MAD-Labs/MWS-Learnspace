import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { isTestEnvironment } from "../constants/environment";
import { env } from "./env";

// Where private files are kept. The services know only this: a folder on disk is one way to keep them, an object store another.
export interface MediaStorage {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  delete(key: string): Promise<void>;
}

// A new key for a file: random, with a folder per owner, and nothing of the name the file came with.
export const newMediaKey = (ownerId: string) => `${ownerId}/${randomUUID()}`;

const KEY = /^[0-9a-f-]{36}\/[0-9a-f-]{36}$/;

// Files in a folder outside every public one. A key that is not one of ours, or that would leave the folder, is refused.
export class LocalMediaStorage implements MediaStorage {
  constructor(private readonly root: string) {}

  #path(key: string): string {
    if (!KEY.test(key)) throw new Error("Not a storage key");
    const path = resolve(this.root, key);
    if (!path.startsWith(resolve(this.root) + sep)) throw new Error("Not a storage key");
    return path;
  }

  async put(key: string, bytes: Uint8Array): Promise<void> {
    const path = this.#path(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
  }

  async get(key: string): Promise<Uint8Array | null> {
    try {
      return await readFile(this.#path(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    await rm(this.#path(key), { force: true });
  }
}

const root = env.PRIVATE_MEDIA_ROOT ?? (isTestEnvironment() ? join(tmpdir(), "learnspace-test-media") : ".private-media");

export const mediaStorage: MediaStorage = new LocalMediaStorage(root);
