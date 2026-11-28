import path from "node:path";
import express, { type Express } from "express";
import cors from "cors";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
app.use(cors({ credentials: true, origin: true }));
// Higher limit than the default 100kb: service visit photos are sent as
// base64 data URLs inside JSON request bodies.
app.use(express.json({ limit: "12mb" }));
app.use(express.urlencoded({ extended: true, limit: "12mb" }));
app.use(
  clerkMiddleware((req) => ({
    // This server runs on the workshop PC, whose Windows clock can drift a few
    // seconds behind Clerk's. With the default 5s tolerance a freshly issued
    // session token is rejected as "issued in the future" (401) until the clock
    // catches up, so every page load stalled ~3-4s. Allow up to 60s of skew.
    clockSkewInMs: 60_000,
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  })),
);

app.use("/api", router);

// Production on the workshop PC: one process serves both the API and the built
// web app (STATIC_DIR = artifacts/service-auto-manager/dist/public). In
// development Vite serves the web app instead and this is skipped.
const staticDir = process.env["STATIC_DIR"];
if (staticDir) {
  const indexHtml = path.join(staticDir, "index.html");
  app.use(
    express.static(staticDir, {
      index: false,
      setHeaders: (res, file) => {
        // Hashed build assets can be cached; the app shell and service worker must not be.
        if (/[\\/]assets[\\/]/.test(file)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        else res.setHeader("Cache-Control", "no-cache");
      },
    }),
  );
  // Client-side routes (/vehicles, /team, …) all load the app shell.
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api")) return next();
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(indexHtml);
  });
}

export default app;
