import "dotenv/config";
import db from "mongoose";
import { createServer } from "node:http";
import { once } from "node:events";
import { createApp, log } from "./app.mjs";
import { realtime } from "./realtime.mjs";
import { databaseOptions } from "./database.mjs";
import { missingStorage } from "./catalog.mjs";

const env = process.env;
env.CLERK_PUBLISHABLE_KEY ||=
  env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || env.VITE_CLERK_PUBLISHABLE_KEY || "";
const preview = process.argv.includes("--preview");
let replica, server, live;
async function close() {
  await live?.stream.close();
  if (live) await live.io.close();
  else if (server?.listening)
    await new Promise((resolve) => server.close(resolve));
  await db.disconnect();
  await replica?.stop();
}

async function start() {
  const errors = [];
  if (preview && env.NODE_ENV !== "development")
    errors.push("Preview requires NODE_ENV=development");
  const port = Number(env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    errors.push("PORT must be an integer from 1 to 65535");
  const origins = [];
  for (const entry of (env.ALLOWED_ORIGINS || "").split(",")) {
    try {
      const url = new URL(entry.trim());
      if (
        !["https:", "http:"].includes(url.protocol) ||
        (env.NODE_ENV === "production" && url.protocol !== "https:") ||
        url.href !== url.origin + "/"
      )
        throw Error();
      origins.push(url.origin);
    } catch {
      errors.push(
        "Check ALLOWED_ORIGINS. Use exact HTTP(S) origins and HTTPS in production.",
      );
      break;
    }
  }
  const missing = ["CLERK_SECRET_KEY", "CLERK_PUBLISHABLE_KEY"].filter(
    (key) => !env[key]?.trim(),
  );
  if (missing.length && !preview) errors.push("Set " + missing.join(", "));
  if (
    env.VITE_CLERK_PUBLISHABLE_KEY &&
    env.CLERK_PUBLISHABLE_KEY &&
    env.VITE_CLERK_PUBLISHABLE_KEY !== env.CLERK_PUBLISHABLE_KEY
  )
    errors.push("Clerk publishable keys must match");
  if (
    env.CLERK_SECRET_KEY &&
    env.CLERK_PUBLISHABLE_KEY &&
    env.CLERK_SECRET_KEY.split("_")[1] !==
      env.CLERK_PUBLISHABLE_KEY.split("_")[1]
  )
    errors.push(
      "Clerk keys must both be development or both be production keys",
    );
  if (!preview) {
    try {
      databaseOptions(env.MONGODB_URI);
    } catch (error) {
      errors.push(error.message);
    }
  }
  const storage = missingStorage(env);
  log.info(
    { storage: storage.length ? "MongoDB" : "Cloudinary" },
    "Listing photo storage",
  );
  if (errors.length) {
    log.error({ errors }, "Check root .env");
    process.exitCode = 1;
    return;
  }
  if (preview) {
    log.warn(
      "Using temporary local MongoDB. Preview data disappears on shutdown.",
    );
    const { MongoMemoryReplSet } = await import("mongodb-memory-server-core");
    replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  }
  const uri = replica ? replica.getUri() : env.MONGODB_URI;
  await db.connect(uri, databaseOptions(uri));
  const hello = await db.connection.db.command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid") throw Error();
  await Promise.all(Object.values(db.models).map((m) => m.init()));
  const app = createApp(
    origins,
    missing.length
      ? (_req, res) =>
          res.status(503).json({
            error: "Sign-in unavailable. Configure Clerk on the API server.",
          })
      : undefined,
  );
  server = createServer(app);
  if (!missing.length) live = realtime(server, app, origins);
  else
    log.warn({ missing }, "Public catalog only. Sign-in and sockets disabled.");
  server.listen(port, preview ? "127.0.0.1" : undefined);
  await once(server, "listening");
  log.info({ port }, "API ready");
  for (const event of ["SIGINT", "SIGTERM"]) process.once(event, close);
}
start().catch(async (error) => {
  log.error(
    { type: error.name, code: error.code },
    "Check MongoDB replica set, port and server configuration",
  );
  await close();
  process.exitCode = 1;
});
