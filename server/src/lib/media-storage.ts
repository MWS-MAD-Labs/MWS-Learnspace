import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { isTestEnvironment } from "../constants/environment";
import { Client } from "minio";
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

// The subset of the MinIO client that the storage uses, so a test can stand in for it.
export interface ObjectClient {
  putObject(bucket: string, key: string, bytes: Buffer): Promise<unknown>;
  getObject(bucket: string, key: string): Promise<AsyncIterable<Buffer>>;
  removeObject(bucket: string, key: string): Promise<void>;
  bucketExists(bucket: string): Promise<boolean>;
  makeBucket(bucket: string): Promise<void>;
}

// Files in a bucket of an object store. The same keys as the folder, and the same refusal of anything that is not one of ours; a file is
// never served by an address of the store, only handed over by the service that checks who may read it.
export class MinioMediaStorage implements MediaStorage {
  constructor(
    private readonly client: ObjectClient,
    private readonly bucket: string,
  ) {}

  #key(key: string): string {
    if (!KEY.test(key)) throw new Error("Not a storage key");
    return key;
  }

  async ensureBucket(): Promise<void> {
    if (!(await this.client.bucketExists(this.bucket))) await this.client.makeBucket(this.bucket);
  }

  async put(key: string, bytes: Uint8Array): Promise<void> {
    await this.client.putObject(this.bucket, this.#key(key), Buffer.from(bytes));
  }

  async get(key: string): Promise<Uint8Array | null> {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of await this.client.getObject(this.bucket, this.#key(key))) chunks.push(chunk);
      return new Uint8Array(Buffer.concat(chunks));
    } catch (error) {
      if ((error as { code?: string }).code === "NoSuchKey") return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.removeObject(this.bucket, this.#key(key));
  }
}

const root = env.PRIVATE_MEDIA_ROOT ?? (isTestEnvironment() ? join(tmpdir(), "learnspace-test-media") : ".private-media");

const useMinio = env.MINIO_ENDPOINT !== undefined && !isTestEnvironment();
const minio = useMinio ? new MinioMediaStorage(new Client({ endPoint: env.MINIO_ENDPOINT!, port: env.MINIO_PORT, useSSL: env.MINIO_USE_SSL, accessKey: env.MINIO_ACCESS_KEY, secretKey: env.MINIO_SECRET_KEY }) as unknown as ObjectClient, env.MINIO_BUCKET) : null;

export const mediaStorage: MediaStorage = minio ?? new LocalMediaStorage(root);

// Makes the bucket when the store is MinIO and it is not there yet; nothing to do for the folder.
export const prepareMediaStorage = async (): Promise<void> => {
  await minio?.ensureBucket();
};
