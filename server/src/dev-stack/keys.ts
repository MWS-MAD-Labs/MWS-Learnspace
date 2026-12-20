import { webcrypto } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

type JsonWebKey = webcrypto.JsonWebKey;

const ALGORITHM = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;
const KEY_PARAMS = { ...ALGORITHM, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };

export type StackKeys = { privateKey: webcrypto.CryptoKey; publicJwk: JsonWebKey };

type Stored = { privateJwk: JsonWebKey; publicJwk: JsonWebKey };

const importPrivate = (jwk: JsonWebKey) => webcrypto.subtle.importKey("jwk", jwk, ALGORITHM, true, ["sign"]);

// The signing key of the fake Hub. With a file, the key survives a restart, so a cookie stays valid;
// without one (the tests) it lives as long as the process.
export async function loadKeys(file?: string): Promise<StackKeys> {
  if (file && existsSync(file)) {
    const stored = JSON.parse(readFileSync(file, "utf8")) as Stored;
    return { privateKey: await importPrivate(stored.privateJwk), publicJwk: stored.publicJwk };
  }
  const pair = await webcrypto.subtle.generateKey(KEY_PARAMS, true, ["sign", "verify"]);
  const publicJwk = await webcrypto.subtle.exportKey("jwk", pair.publicKey);
  if (file) {
    mkdirSync(dirname(file), { recursive: true });
    const stored: Stored = { privateJwk: await webcrypto.subtle.exportKey("jwk", pair.privateKey), publicJwk };
    writeFileSync(file, JSON.stringify(stored), { mode: 0o600 });
  }
  return { privateKey: pair.privateKey, publicJwk };
}

export const signWith = async (key: webcrypto.CryptoKey, input: string) => Buffer.from(await webcrypto.subtle.sign(ALGORITHM, key, new TextEncoder().encode(input))).toString("base64url");
