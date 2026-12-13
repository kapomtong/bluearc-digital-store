import type { Request, Response } from "express";
import { createApp } from "../server/_core/app";

const app = createApp();
const ALLOWED_TRPC_PATH = /^trpc(?:\/[A-Za-z0-9._~,-]+)*$/;

function sendJson(res: Response, statusCode: number, body: Record<string, string>) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

/**
 * Vercel rewrites /api/* to this shared function and records the original suffix
 * in __vercel_route. Restore the original Express URL before dispatching so tRPC,
 * OAuth, health and public-config routes continue to see their normal paths.
 */
export function vercelApiHandler(req: Request, res: Response) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const routeValues = url.searchParams.getAll("__vercel_route");

  if (routeValues.length !== 1) {
    return sendJson(res, routeValues.length > 1 ? 400 : 404, { error: "Invalid API route" });
  }

  const route = routeValues[0]?.replace(/^\/+/, "") ?? "";
  const safeSegments = route.split("/").every(segment => segment !== "." && segment !== "..");
  const allowed = safeSegments && (
    route === "health" ||
    route === "platform/config.js" ||
    route === "oauth/callback" ||
    /^bluearc(?:\/[A-Za-z0-9._~,-]+)*$/.test(route) ||
    ALLOWED_TRPC_PATH.test(route)
  );

  if (!allowed) {
    return sendJson(res, 404, { error: "Not found" });
  }

  url.searchParams.delete("__vercel_route");
  req.url = `/api/${route}${url.search}`;
  return app(req, res);
}

export default vercelApiHandler;
