import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { getServerEnv } from "@/server/config/env";

/** AES-256-GCM ciphertext with its nonce and authentication tag, base64. */
export interface SealedSecret {
  iv: string;
  tag: string;
  data: string;
}

export function isSecretBoxConfigured(): boolean {
  return Boolean(getServerEnv().SECRETS_ENCRYPTION_KEY);
}

function key(): Buffer {
  const value = getServerEnv().SECRETS_ENCRYPTION_KEY;
  if (!value) throw new Error("SECRETS_ENCRYPTION_KEY is not configured.");
  return Buffer.from(value, "base64");
}

/**
 * Encrypts a secret for storage. `context` (e.g. the user ID) is bound as
 * additional authenticated data, so a ciphertext copied to another record
 * fails to decrypt.
 */
export function seal(plaintext: string, context: string): SealedSecret {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(context, "utf8"));
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return { iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") };
}

/** Decrypts a sealed secret; throws if it was tampered with or the context differs. */
export function open(sealed: SealedSecret, context: string): string {
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(sealed.iv, "base64"));
  decipher.setAAD(Buffer.from(context, "utf8"));
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(sealed.data, "base64")), decipher.final()]).toString("utf8");
}
