import { createHmac, timingSafeEqual } from "node:crypto";
import { NakoPayError } from "./errors.js";
import type { Event } from "./types.js";

const DEFAULT_TOLERANCE = 300; // 5 minutes

/**
 * Verify a webhook signature header and return the parsed event.
 *
 * Signature header format:  `t=<unix>,v1=<hex_hmac>`
 * Signed payload: `${t}.${rawBody}`
 *
 * @throws {NakoPayError} on invalid format, bad signature, or stale timestamp.
 */
export function constructEvent<T = unknown>(
  payload: string | Buffer | Uint8Array,
  signatureHeader: string | null | undefined,
  secret: string,
  tolerance: number = DEFAULT_TOLERANCE,
): Event<T> {
  if (!signatureHeader) {
    throw new NakoPayError({
      code: "signature_missing",
      message: "missing X-NakoPay-Signature header",
      type: "signature_verification_error",
    });
  }
  if (!secret) {
    throw new NakoPayError({
      code: "secret_missing",
      message: "webhook secret is required",
      type: "signature_verification_error",
    });
  }

  const parts = Object.fromEntries(
    signatureHeader.split(",").map((kv) => {
      const i = kv.indexOf("=");
      return [kv.slice(0, i).trim(), kv.slice(i + 1).trim()];
    }),
  );
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isFinite(t) || !v1) {
    throw new NakoPayError({
      code: "signature_invalid",
      message: "malformed signature header",
      type: "signature_verification_error",
    });
  }

  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - t) > tolerance) {
    throw new NakoPayError({
      code: "signature_timestamp_outside_tolerance",
      message: `timestamp ${t} outside tolerance window of ${tolerance}s`,
      type: "signature_verification_error",
    });
  }

  const body = typeof payload === "string" ? payload : Buffer.from(payload).toString("utf8");
  const expected = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(v1, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new NakoPayError({
      code: "signature_mismatch",
      message: "signature does not match expected value",
      type: "signature_verification_error",
    });
  }

  try {
    return JSON.parse(body) as Event<T>;
  } catch {
    throw new NakoPayError({
      code: "payload_invalid_json",
      message: "webhook payload is not valid JSON",
      type: "signature_verification_error",
    });
  }
}
