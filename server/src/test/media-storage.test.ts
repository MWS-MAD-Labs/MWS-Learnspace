import { afterAll, describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalMediaStorage, newMediaKey } from "../lib/media-storage";

const roots: string[] = [];
const storage = async () => {
  const root = await mkdtemp(join(tmpdir(), "learnspace-media-test-"));
  roots.push(root);
  return { root, storage: new LocalMediaStorage(root) };
};
afterAll(() => Promise.all(roots.map((root) => rm(root, { recursive: true, force: true }))));

const OWNER = "5d2c0000-0000-4000-8000-000000000001";

describe("private file storage", () => {
  it("keeps a file under a random key, hands it back, and takes it away", async () => {
    const { root, storage: files } = await storage();
    const key = newMediaKey(OWNER);

    await files.put(key, new Uint8Array([1, 2, 3]));
    expect(existsSync(join(root, key))).toBe(true);
    expect(await files.get(key)).toEqual(new Uint8Array([1, 2, 3]));
    await files.delete(key);
    expect(await files.get(key)).toBeNull();
    await files.delete(key);
  });

  it("makes a different key every time, with nothing of a name in it", () => {
    const keys = new Set(Array.from({ length: 20 }, () => newMediaKey(OWNER)));
    expect(keys.size).toBe(20);
    expect([...keys][0]).toMatch(/^[0-9a-f-]{36}\/[0-9a-f-]{36}$/);
  });

  it("refuses a key that is not one of its own or that would leave the folder", async () => {
    const { storage: files } = await storage();

    for (const key of ["../outside", "/etc/passwd", `${OWNER}/../../x`, "a/b", "", `${OWNER}/${OWNER}/extra`]) {
      await expect(files.put(key, new Uint8Array([1]))).rejects.toThrow();
      await expect(files.get(key)).rejects.toThrow();
      await expect(files.delete(key)).rejects.toThrow();
    }
  });

  it("does not write over a file that is there", async () => {
    const { storage: files } = await storage();
    const key = newMediaKey(OWNER);
    await files.put(key, new Uint8Array([1]));

    await expect(files.put(key, new Uint8Array([2]))).rejects.toThrow();
    expect(await files.get(key)).toEqual(new Uint8Array([1]));
  });
});
