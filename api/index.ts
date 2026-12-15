import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import { publicPlatformScript } from "../server/_core/publicConfig.js";
import { registerBlueArcRoutes } from "../server/bluearc/routes.js";
import { applySecurityHeaders } from "../server/bluearc/security.js";

const ALLOWED_TRPC_PATH = /^trpc(?:\/[A-Za-z0-9._~,-]+)*$/;

function createVercelApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(applySecurityHeaders);
  app.use(express.json({ limit: "4mb" }));
  app.use(express.urlencoded({ limit: "4mb", extended: true }));

  app.get("/api/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ status: "ok" });
  });

  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });

  registerBlueArcRoutes(app);

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    const message = error instanceof Error ? error.message : "เกิดข้อผิดพลาดในเซิร์ฟเวอร์";
    res.status(500).json({ error: message });
  });

  return app;
}

const app = createVercelApp();

function sendJson(res: Response, statusCode: number, body: Record<string, string>) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

export async function vercelApiHandler(req: Request, res: Response) {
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

  if (route === "oauth/callback" || ALLOWED_TRPC_PATH.test(route)) {
    const { createApp } = await import("../server/_core/app.js");
    return createApp()(req, res);
  }

  return app(req, res);
}

export default vercelApiHandler;
