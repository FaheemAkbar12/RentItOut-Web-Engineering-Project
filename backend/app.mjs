import express from "express";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import pino from "pino";
import { clerkMiddleware, getAuth, clerkClient } from "@clerk/express";
import db from "mongoose";
import { z } from "zod";
import {
  Listing,
  Booking,
  Review,
  User,
  Category,
  check,
  visible,
  oid,
  tx,
  Payment,
  Favorite,
  Report,
  Notification,
  Conversation,
  Message,
  Audit,
  party,
  short,
  long,
  notify,
} from "./data.mjs";
import { catalog, manage, list, search } from "./catalog.mjs";
import { reserve, transition } from "./reservations.mjs";
export const log = pino({ enabled: process.env.NODE_ENV !== "test" });
async function identify(req, res, next) {
  check(
    /^Bearer \S+$/.test(req.get("authorization") || ""),
    401,
    "Please sign in",
  );
  const { userId } = getAuth(req);
  check(userId, 401, "Please sign in");
  let u = await User.findOne({ clerk: userId });
  if (!u || req.path === "/me") {
    const profile = await clerkClient.users.getUser(userId);
    check(
      profile.primaryEmailAddress?.verification?.status === "verified",
      403,
      "Verify your primary email",
    );
    u = await User.findOneAndUpdate(
      { clerk: userId },
      {
        name: profile.fullName || profile.firstName || "Member",
        image: profile.imageUrl,
      },
      { returnDocument: "after", upsert: true },
    );
  }
  check(!u.suspended, 403, "Account suspended");
  req.user = u;
  next();
}
const feedback = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  text: long,
});
const both = (c, u) => (c.owner.equals(u) ? c.guest : c.owner);
export function createApp(
  origins,
  auth = [clerkMiddleware({ authorizedParties: origins }), identify],
) {
  const app = express();
  if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
  app.use(helmet(), cors({ origin: origins }), express.json({ limit: "32kb" }));
  app.get("/health", (_, res) =>
    res
      .status(db.connection.readyState === 1 ? 200 : 503)
      .json({ ready: db.connection.readyState === 1 }),
  );
  app.use(
    rateLimit({
      limit: 180,
      windowMs: 60000,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "Slow down" },
    }),
  );
  app.use((req, res, next) => {
    res.on("finish", () =>
      log.info({
        method: req.method,
        path: req.route?.path,
        status: res.statusCode,
      }),
    );
    next();
  });
  catalog(app);
  app.use(auth);
  app.use((req, res, next) => {
    req.body ??= {};
    next();
  });
  manage(app);
  app.get("/me", ({ user }, res) => res.json(user));
  app.patch("/profile", async ({ user, body }, res) => {
    user.phone = z
      .string()
      .regex(/^(?:\+92|0)3\d{9}$/)
      .parse(body.phone);
    res.json(await user.save());
  });
  for (const [path, model, filter] of [
    ["bookings", Booking, party],
    ["payments", Payment, party],
    ["notifications", Notification, (user) => ({ user })],
    ["reviews", Review, (author) => ({ author })],
  ])
    app.get("/" + path, async ({ query, user }, res) => {
      const where = filter(user.id);
      if (model === Booking) {
        if (query.kind) where.kind = z.enum(["ride", "item"]).parse(query.kind);
        if (query.status) where.status = short.parse(query.status);
        if (query.side === "incoming") where.owner = user.id;
        if (query.side === "outgoing") where.guest = user.id;
      }
      res.json(await list(model.find(where), query));
    });
  app.get("/unread", async ({ user }, res) =>
    res.json({
      unread: await Notification.countDocuments({
        user: user.id,
        read: { $ne: true },
      }),
    }),
  );
  app.get("/stats", async ({ user }, res) => {
    const all = party(user._id);
    const [listings, rides, bookings, active, completed, unread, [income]] =
      await Promise.all([
        ...["item", "ride"].map((kind) =>
          Listing.countDocuments({ kind, owner: user.id, ...visible }),
        ),
        ...[{}, { status: "active" }, { status: "completed" }].map((f) =>
          Booking.countDocuments({ ...all, ...f }),
        ),
        Notification.countDocuments({ user: user.id, read: { $ne: true } }),
        Payment.aggregate([
          { $match: { owner: user._id, status: "paid" } },
          { $group: { _id: null, value: { $sum: "$amount" } } },
        ]),
      ]);
    res.json({
      listings,
      rides,
      bookings,
      active,
      completed,
      unread,
      received: income?.value || 0,
    });
  });
  app.patch("/notifications/:id", async ({ user, params }, res) =>
    res.json(
      await Notification.updateMany(
        {
          user: user.id,
          ...(params.id === "all" ? {} : { _id: oid.parse(params.id) }),
        },
        { read: true },
      ),
    ),
  );
  app.post("/quotes", async ({ user, body }, res) =>
    res.json(await reserve(user._id, body, false)),
  );
  app.post("/bookings", async ({ user, body }, res) =>
    res.status(201).json(await reserve(user._id, body, true)),
  );
  app.get("/bookings/:id", async ({ user, params }, res) => {
    const b = await Booking.findOne({
      ...party(user.id),
      _id: oid.parse(params.id),
    });
    check(b, 404);
    res.json(b);
  });
  app.patch("/bookings/:id", async ({ params, user, body }, res) =>
    res.json(
      await tx(async (session) =>
        transition(
          await Booking.findById(oid.parse(params.id)).session(session),
          user,
          short.parse(body.status),
          session,
        ),
      ),
    ),
  );
  app.patch("/payments/:id", async ({ params, user, body }, res) =>
    res.json(
      await tx(async (session) => {
        const p = await Payment.findOne({
          _id: oid.parse(params.id),
          owner: user.id,
          provider: "cash",
        }).session(session);
        check(p, 403);
        const b = await Booking.findById(p.booking).session(session);
        if (body.action === "received") {
          check(
            p.status === "pending" &&
              ["active", "completed"].includes(b.status),
            409,
          );
          p.status = "paid";
        } else if (body.action === "return") {
          check(
            p.status === "paid" &&
              p.deposit &&
              !p.returned &&
              b.status === "completed",
            409,
          );
          p.returned = true;
        } else {
          check(body.action === "refund" && p.status === "paid", 409);
          p.status = "refunded";
          p.returned = true;
        }
        await notify(
          p.guest,
          "Cash record · " + body.action,
          session,
          "dashboard.html#payments",
        );
        return p.save({ session });
      }),
    ),
  );
  app.get("/favorites", async ({ user, query }, res) =>
    res.json(
      await list(
        Favorite.find({ user: user.id }).populate({
          path: "listing",
          match: visible,
        }),
        query,
      ),
    ),
  );
  app.put("/favorites/:id", async ({ user, params }, res) => {
    const listing = oid.parse(params.id);
    check(await Listing.exists({ _id: listing, ...visible }), 404);
    res.json(
      await Favorite.findOneAndUpdate(
        { user: user.id, listing },
        { $setOnInsert: { listing } },
        { upsert: true, returnDocument: "after" },
      ),
    );
  });
  app.delete("/favorites/:id", async ({ user, params }, res) =>
    res.json(
      await Favorite.deleteOne({
        user: user.id,
        listing: oid.parse(params.id),
      }),
    ),
  );
  app.post("/reviews", async ({ user, body }, res) =>
    res.json(
      await tx(async (session) => {
        const b = await Booking.findOne({
          _id: oid.parse(body.booking),
          guest: user.id,
          status: "completed",
        }).session(session);
        check(b && !b.owner.equals(user._id), 403);
        await notify(
          b.owner,
          "Review on " + b.title,
          session,
          (b.kind === "ride" ? "traveldetail" : "itemdetail") +
            ".html?id=" +
            b.listing,
        );
        return new Review({
          ...feedback.parse(body),
          author: user.id,
          listing: b.listing,
          booking: b.id,
        }).save({ session });
      }),
    ),
  );
  app.put("/reviews/:id", async ({ user, params, body }, res) => {
    const r = await Review.findOneAndUpdate(
      { _id: oid.parse(params.id), author: user.id, hidden: { $ne: true } },
      feedback.parse(body),
      { returnDocument: "after" },
    );
    check(r, 403);
    res.json(r);
  });
  app.delete("/reviews/:id", async ({ user, params }, res) => {
    const r = await Review.findOneAndDelete({
      _id: oid.parse(params.id),
      author: user.id,
      hidden: { $ne: true },
    });
    check(r, 403);
    res.json(r);
  });
  app.post("/reports", async ({ user, body }, res) => {
    const review = oid.parse(body.review);
    check(await Review.exists({ _id: review }), 404);
    res.json(
      await Report.create({
        author: user.id,
        review,
        text: long.parse(body.text),
      }),
    );
  });
  app.post("/conversations", async ({ user, body }, res) => {
    const l = await Listing.findOne({
      _id: oid.parse(body.listing),
      ...visible,
    });
    check(l && !l.owner.equals(user._id), 403);
    res.json(
      await Conversation.findOneAndUpdate(
        { guest: user.id, listing: l.id },
        { $setOnInsert: { owner: l.owner, title: l.title } },
        { upsert: true, returnDocument: "after" },
      ),
    );
  });
  app.get("/conversations", async ({ user, query }, res) => {
    const rows = await list(Conversation.find(party(user.id)), query).lean();
    res.json(
      await Promise.all(
        rows.map(async (c) => ({
          ...c,
          unread: await Message.countDocuments({
            conversation: c._id,
            recipient: user.id,
            read: null,
          }),
        })),
      ),
    );
  });
  app.use("/messages/:id", async (req, res, next) => {
    req.chat = await Conversation.findOne({
      ...party(req.user.id),
      _id: oid.parse(req.params.id),
    });
    check(req.chat, 403);
    next();
  });
  app.get("/messages/:id", async ({ chat, query, user }, res) =>
    res.json({
      peer: both(chat, user.id),
      messages: await list(Message.find({ conversation: chat.id }), query),
    }),
  );
  app.patch("/messages/:id", async ({ chat, user }, res) => {
    const result = await Message.updateMany(
      { conversation: chat.id, recipient: user.id, read: null },
      { read: new Date() },
    );
    if (result.modifiedCount)
      app.locals.io?.to(String(both(chat, user.id))).emit("receipt", chat.id);
    res.json(result);
  });
  app.post("/messages/:id", async ({ chat, user, body }, res) =>
    res.json(
      await tx(async (session) => {
        const recipient = both(chat, user.id);
        await notify(
          recipient,
          "Message about " + chat.title,
          session,
          "dashboard.html?chat=" + chat.id + "#messages",
        );
        return new Message({
          conversation: chat.id,
          sender: user.id,
          recipient,
          text: long.parse(body.text),
        }).save({ session });
      }),
    ),
  );
  app.use("/admin", (req, res, next) => {
    check(req.user.admin, 403);
    next();
  });
  const tables = {
    users: User,
    listings: Listing,
    bookings: Booking,
    reviews: Review,
    reports: Report,
    categories: Category,
    audit: Audit,
    payments: Payment,
  };
  app.get("/admin/stats", async (_, res) => {
    const counts = await Promise.all(
      Object.entries(tables).map(async ([k, m]) => [
        k,
        await m.countDocuments(),
      ]),
    );
    const [cash] = await Payment.aggregate([
      { $match: { status: "paid" } },
      { $group: { _id: null, value: { $sum: "$amount" } } },
    ]);
    res.json({
      ...Object.fromEntries(counts),
      rides: await Listing.countDocuments({ kind: "ride" }),
      items: await Listing.countDocuments({ kind: "item" }),
      active: await Booking.countDocuments({ status: "active" }),
      completed: await Booking.countDocuments({ status: "completed" }),
      received: cash?.value || 0,
    });
  });
  app.get("/admin/:table", async ({ params, query }, res) => {
    const m = tables[z.enum(Object.keys(tables)).parse(params.table)];
    const f = query.q
      ? {
          $or: ["title", "text", "name", "status", "kind", "action"].map(
            (k) => ({ [k]: search(query.q) }),
          ),
        }
      : {};
    res.json(await list(m.find(f).select("-clerk -phone -key"), query));
  });
  app.post("/admin/categories", async ({ body, user }, res) =>
    res.json(
      await tx(async (session) => {
        const c = await new Category({ name: short.parse(body.name) }).save({
          session,
        });
        await new Audit({
          actor: user.id,
          action: "create category",
          target: c.id,
        }).save({ session });
        return c;
      }),
    ),
  );
  app.patch("/admin/:table/:id", async ({ body, user, params }, res) => {
    const t = z
      .enum(["users", "listings", "reviews", "reports", "categories"])
      .parse(params.table);
    const key =
      t === "users" ? "suspended" : t === "reports" ? "resolved" : "hidden";
    const value = z.boolean().parse(body.value);
    const record = await tx(async (session) => {
      const r = await tables[t].findOneAndUpdate(
        {
          _id: oid.parse(params.id),
          ...(t === "users" ? { admin: { $ne: true } } : {}),
        },
        { [key]: value },
        { returnDocument: "after", session },
      );
      check(r, 404);
      await new Audit({
        actor: user.id,
        action: t + " " + key + " " + value,
        target: r.id,
      }).save({ session });
      return r;
    });
    if (t === "users" && value)
      app.locals.io?.in(record.id).disconnectSockets();
    res.json({ [key]: value });
  });
  app.use((req, res) => res.status(404).json({ error: "Unknown endpoint" }));
  app.use((err, req, res, next) => {
    const invalid =
      err instanceof z.ZodError ||
      err.name === "MulterError" ||
      err.name === "ValidationError";
    const code = invalid
      ? 400
      : err.code === 11000 || err.name === "VersionError"
        ? 409
        : err.status || 500;
    if (code >= 500) log.error({ type: err.name, route: req.route?.path });
    res.status(code).json({
      error:
        err.expose && err.type !== "entity.parse.failed"
          ? err.message
          : code === 409
            ? "Already exists or changed"
            : code === 400
              ? "Check your inputs"
              : code === 401
                ? "Sign in again"
                : "Request failed",
    });
  });
  return app;
}
