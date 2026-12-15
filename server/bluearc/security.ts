import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { BlueArcHttpError } from "./supabase.js";

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: Request): string {
  // Rely on Express req.ip (configured with trust proxy) rather than raw spoofable x-forwarded-for
  const ip = (req.ip || req.socket?.remoteAddress || "unknown").trim();
  return ip || "unknown";
}

function checkInMemoryRateLimit(key: string, max: number, windowMs: number): void {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  bucket.count += 1;
  if (bucket.count > max) {
    throw new BlueArcHttpError(429, "ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่", "RATE_LIMITED");
  }
}

export async function checkRateLimit(
  req: Request,
  scope: string,
  max: number,
  windowMs: number,
  subjectKey?: string,
): Promise<void> {
  const ip = getClientIp(req);
  const key = subjectKey ? `rl:${scope}:${ip}:${subjectKey}` : `rl:${scope}:${ip}`;

  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (upstashUrl && upstashToken) {
    try {
      const response = await fetch(`${upstashUrl.replace(/\/+$/, "")}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", key],
          ["PEXPIRE", key, String(windowMs), "NX"],
        ]),
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) {
        const data = (await response.json()) as Array<{ result?: number }>;
        const count = Number(data?.[0]?.result ?? 0);
        if (count > max) {
          throw new BlueArcHttpError(429, "ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่", "RATE_LIMITED");
        }
        return;
      }
    } catch (err) {
      if (err instanceof BlueArcHttpError) throw err;
      // Fall back to in-memory if Upstash is temporarily unreachable
    }
  }

  checkInMemoryRateLimit(key, max, windowMs);
}

function getOtpSecret(): string {
  return (
    process.env.BLUEARC_OTP_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SESSION_SECRET ||
    "bluearc-dev-otp-secret-change-in-prod"
  );
}

export function hashEmailOtp(userId: string, email: string, otp: string): string {
  const normalized = `${userId}:${email.trim().toLowerCase()}:${otp.trim()}`;
  return createHmac("sha256", getOtpSecret()).update(normalized).digest("hex");
}

export function verifyEmailOtpHash(userId: string, email: string, otp: string, expectedHash: string): boolean {
  if (!expectedHash || typeof expectedHash !== "string") return false;
  const computed = hashEmailOtp(userId, email, otp);
  const left = Buffer.from(computed, "utf8");
  const right = Buffer.from(expectedHash, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function applySecurityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https:",
      "style-src 'self' 'unsafe-inline' https:",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https:",
      "connect-src 'self' https: wss:",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  );
  next();
}
