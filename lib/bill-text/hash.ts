import { createHash } from "node:crypto";

export function contentHash(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function sameContent(stored: readonly string[], hash: string): boolean {
  return stored.some((item) => item === hash);
}
