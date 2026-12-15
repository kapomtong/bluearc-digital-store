import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { registerBlueArcRoutes } from "../bluearc/routes";
import { applySecurityHeaders } from "../bluearc/security";

/**
 * Creates the API-only Express application shared by the local server and Vercel.
 * Static assets are served by the selected host (Express locally/Manus, Vercel's
 * static output on Vercel), not by this API handler.
 */
export function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(applySecurityHeaders);
  const bodyLimit = process.env.VERCEL ? "4mb" : "8mb";

  app.use(express.json({ limit: bodyLimit }));
  app.use(express.urlencoded({ limit: bodyLimit, extended: true }));

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });

  registerOAuthRoutes(app);
  registerBlueArcRoutes(app);
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );

  return app;
}
