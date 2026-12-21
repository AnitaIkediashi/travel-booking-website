import { decryptObject } from "@/utils/crypto";

export const SUCCESS_LINK_MAX_AGE_MS = 24 * 60 * 60 * 1000;

// Returns null for anything wrong: malformed, tampered, wrong key, or too old
export function readSuccessToken<T extends { iat?: number }>(
  encoded: string,
  now: number = Date.now(),
): T | null {
  try {
    const payload = decryptObject<T>(decodeURIComponent(encoded));
    if (typeof payload.iat !== "number") return null;
    if (now - payload.iat > SUCCESS_LINK_MAX_AGE_MS) return null;
    return payload;
  } catch {
    return null;
  }
}
