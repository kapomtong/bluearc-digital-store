import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { vercelApiHandler } from "../../api/index";

describe("Vercel API adapter", () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createServer(vercelApiHandler as unknown as RequestListener);
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        const address = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (!server) return;
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  });

  it("restores the original API path for the health endpoint", async () => {
    const response = await fetch(`${baseUrl}/api/index?__vercel_route=health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("routes public runtime configuration through the function", async () => {
    const response = await fetch(`${baseUrl}/api/index?__vercel_route=platform%2Fconfig.js`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/javascript");
    expect(await response.text()).toContain("window.__MANUS_CONFIG__");
  });

  it("rejects unknown and ambiguous route parameters", async () => {
    const unknown = await fetch(`${baseUrl}/api/index?__vercel_route=health%2F..%2Foauth%2Fcallback`);
    expect(unknown.status).toBe(404);

    const duplicate = await fetch(`${baseUrl}/api/index?__vercel_route=health&__vercel_route=health`);
    expect(duplicate.status).toBe(400);
  });
});
