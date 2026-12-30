import { it, expect, beforeAll, afterAll, vi } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import db from "mongoose";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../backend/app.mjs";
import {
  User,
  Listing,
  Booking,
  Payment,
  check,
  Notification,
} from "../backend/data.mjs";
import { day, calculate } from "../backend/reservations.mjs";
import { v2 as cloud } from "cloudinary";
import sharp from "sharp";
import { databaseOptions, probe } from "../backend/database.mjs";
it("checks database readiness independently of provider credentials", async () => {
  expect(() => databaseOptions("mongodb+srv://user:@example.invalid/")).toThrow(
    "Empty database password",
  );
  expect(() =>
    databaseOptions("mongodb+srv://user:<db_password>@example.invalid/"),
  ).toThrow();
  expect(databaseOptions("mongodb://localhost/custom")).not.toHaveProperty(
    "dbName",
  );
  expect(await probe(repl.getUri())).toEqual({
    connected: true,
    rentitout: true,
    transactionTopology: true,
  });
});
it("filters history and cancels future passengers when a driver archives a ride", async () => {
  const { body: l } = await call(owner, "post", "listings", ride).expect(201);
  const { body: b } = await call(guest, "post", "bookings", {
    listing: l._id,
    quantity: 1,
    total: 200,
    key: randomUUID(),
  }).expect(201);
  const incoming = await call(
    owner,
    "get",
    "bookings?kind=ride&side=incoming&status=confirmed",
  ).expect(200);
  expect(incoming.body.some((row) => row._id === b._id)).toBe(true);
  await call(owner, "delete", "listings/" + l._id).expect(200);
  expect((await Booking.findById(b._id)).status).toBe("cancelled");
  expect((await Payment.findOne({ booking: b._id })).status).toBe("cancelled");
  await call(guest, "patch", "notifications/all", {}).expect(200);
  expect((await call(guest, "get", "unread")).body.unread).toBe(0);
});
it("suspends and restores accounts with admin authorization", async () => {
  const path = "admin/users/" + other.id;
  await call(guest, "patch", path, { value: true }).expect(403);
  await call(admin, "patch", path, { value: true }).expect(200);
  await call(other, "get", "me").expect(401);
  await call(admin, "patch", path, { value: false }).expect(200);
  await call(other, "get", "me").expect(200);
});
import { createServer } from "node:http";
import { once } from "node:events";
import { io as client } from "socket.io-client";
import { realtime } from "../backend/realtime.mjs";
let repl, app, owner, guest, other, admin;
it("delivers committed notifications to one authenticated socket room", async () => {
  const server = createServer(app);
  const { io, stream } = realtime(server, app, [], async (token) => {
    if (!["owner", "other"].includes(token)) throw Error();
    return { sub: token, sid: "test", exp: Math.floor(Date.now() / 1000) + 60 };
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port;
  const sockets = ["invalid", "owner", "other"].map((token) =>
    client(url, {
      auth: { token },
      transports: ["websocket"],
      reconnection: false,
      forceNew: true,
    }),
  );
  try {
    const [bad, recipient, unrelated] = sockets;
    const [rejected] = await Promise.all([
      once(bad, "connect_error"),
      once(recipient, "connect"),
      once(unrelated, "connect"),
    ]);
    expect(rejected[0].message).toBe("Unauthorized");
    const spy = vi.fn();
    unrelated.on("notification", spy);
    const received = once(recipient, "notification");
    await Notification.create({
      user: owner.id,
      text: "Private update",
      link: "dashboard.html",
    });
    expect((await received)[0].text).toBe("Private update");
    expect(spy).not.toHaveBeenCalled();
  } finally {
    sockets.forEach((s) => s.close());
    await stream.close();
    await io.close();
  }
});
beforeAll(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await db.connect(repl.getUri());
  await Promise.all(Object.values(db.models).map((m) => m.init()));
  [owner, guest, other, admin] = await User.create(
    ["owner", "guest", "other", "admin"].map((name) => ({
      name,
      clerk: name,
      admin: name === "admin",
    })),
  );
  app = createApp([], async (req, res, next) => {
    req.user = await User.findOne({ clerk: req.get("x-test") || "anonymous" });
    check(req.user && !req.user.suspended, 401);
    next();
  });
});
afterAll(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await db.disconnect();
  await repl?.stop();
});
const call = (u, method, path, body) =>
  request(app)
    [method]("/" + path)
    .set("x-test", u?.name || "")
    .send(body);
const date = (n) => new Date(Date.now() + day * n).toISOString().slice(0, 10);
const item = {
  kind: "item",
  title: "Camera",
  price: 200,
  deposit: 50,
  description: "Camera kit",
  category: "Photo",
  city: "Karachi",
  area: "Central",
  policies: "Return in case",
  condition: "Good",
};
const ride = {
  ...item,
  kind: "ride",
  departure: date(3) + "T12:00",
  arrival: date(3) + "T15:00",
  seats: 3,
  vehicle: "Car",
  amenities: "AC",
  destination: "Hyderabad",
  dropoff: "Station",
};
it("blocks unsigned requests and non-admin access", async () => {
  await request(app).get("/me").expect(401);
  await call(guest, "get", "admin/stats").expect(403);
  await call(admin, "get", "admin/stats").expect(200);
  await call(guest, "patch", "profile", {
    admin: true,
    phone: "03001234567",
  }).expect(200);
  await call(guest, "get", "admin/stats").expect(403);
});
it("validates dates and computes Karachi daily prices", () => {
  expect(() => calculate(item, { start: date(-3), end: date(2) })).toThrow();
  expect(() => calculate(item, { start: date(2), end: date(2) })).toThrow();
  expect(calculate(item, { start: date(2), end: date(4) }).total).toBe(450);
});
it("publishes, replaces and serves MongoDB photos without Cloudinary", async () => {
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "");
  const upload = (req, name) =>
    req
      .set("x-test", "owner")
      .field(item)
      .attach("images", "frontend/" + name + ".webp");
  const { body: l } = await upload(
    request(app).post("/listings"),
    "camera",
  ).expect(201);
  const path = "/listings/" + l._id;
  const { body: detail } = await request(app).get(path).expect(200);
  const first = detail.images[0];
  expect(first.url).toMatch(/^\/listing-images\//);
  const response = await request(app)
    .get(first.url)
    .expect(200)
    .expect("Cross-Origin-Resource-Policy", "cross-origin");
  expect((await sharp(response.body).metadata()).format).toBe("webp");
  const { body: edited } = await upload(
    request(app).put(path).field("remove", first._id),
    "tent",
  ).expect(200);
  await request(app).get(first.url).expect(404);
  await request(app).get(edited.images[0].url).expect(200);
  await request(app).delete(path).set("x-test", "owner").expect(200);
  await request(app).get(edited.images[0].url).expect(404);
});
it("decodes uploads, updates owned items, filters, paginates and archives", async () => {
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "isolated-test");
  vi.stubEnv("CLOUDINARY_API_KEY", "isolated-test");
  vi.stubEnv("CLOUDINARY_API_SECRET", "isolated-test");
  vi.spyOn(cloud.uploader, "upload_stream").mockImplementation(
    (_, callback) => ({
      end: () =>
        callback(null, {
          public_id: "test",
          secure_url: "https://example.org/photo",
        }),
    }),
  );
  const post = (buf) =>
    request(app)
      .post("/listings")
      .set("x-test", "owner")
      .field(item)
      .attach("images", buf, "image.png");
  await post(Buffer.from("invalid")).expect(400);
  const png = await sharp({
    create: { width: 10, height: 10, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const { body: l } = await post(png).expect(201);
  const path = "listings/" + l._id;
  await call(guest, "put", path, item).expect(403);
  await call(owner, "put", path, { ...item, price: 300 }).expect(200);
  expect(
    (await request(app).get("/listings?kind=item&max=250")).body,
  ).toHaveLength(0);
  expect(
    (await request(app).get("/listings?kind=item&q=Camera")).body,
  ).toHaveLength(1);
  expect(
    (
      await request(app).get(
        "/listings?kind=item&q=Camera&includeTotal=1&page=2",
      )
    ).body,
  ).toEqual({ rows: [], total: 1 });
  expect(
    (await request(app).get("/listings?kind=item&page=2")).body,
  ).toHaveLength(0);
  await call(guest, "delete", path).expect(403);
  await call(owner, "delete", path).expect(200);
  await request(app)
    .get("/" + path)
    .expect(404);
});
it("serializes overlapping approvals and permits adjacent dates", async () => {
  const l = await Listing.create({ ...item, owner: owner.id });
  const input = {
    listing: l.id,
    start: date(3),
    end: date(5),
    total: 450,
    key: randomUUID(),
  };
  await call(owner, "post", "bookings", input).expect(403);
  await call(guest, "post", "bookings", { ...input, total: 1 }).expect(409);
  const a = await call(guest, "post", "bookings", input).expect(201);
  const b = await call(other, "post", "bookings", {
    ...input,
    key: randomUUID(),
  }).expect(201);
  const change = (u, r, status) =>
    call(u, "patch", "bookings/" + r.body._id, { status });
  await change(other, a, "cancelled").expect(403);
  await change(guest, a, "confirmed").expect(409);
  const results = await Promise.all(
    [a, b].map((r) => change(owner, r, "confirmed")),
  );
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  await call(guest, "post", "quotes", input).expect(409);
  await call(guest, "post", "quotes", {
    ...input,
    start: date(5),
    end: date(7),
  }).expect(200);
  await change(
    owner,
    [a, b][results.findIndex((r) => r.status === 200)],
    "cancelled",
  ).expect(200);
  await call(guest, "post", "quotes", input).expect(200);
  expect(await Notification.countDocuments({ user: owner.id })).toBeGreaterThan(
    0,
  );
});
it("reserves multiple seats once, prevents oversell and restores inventory", async () => {
  const { body: l } = await call(owner, "post", "listings", ride).expect(201);
  const input = { listing: l._id, quantity: 2, total: 400, key: randomUUID() };
  await call(owner, "post", "quotes", input).expect(403);
  const people = [guest, other];
  const results = await Promise.all(
    people.map((u) => call(u, "post", "bookings", input)),
  );
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  const i = results.findIndex((r) => r.status === 201),
    user = people[i],
    id = results[i].body._id;
  expect((await call(user, "post", "bookings", input)).body._id).toBe(id);
  expect((await Listing.findById(l._id)).available).toBe(1);
  await call(user, "post", "quotes", { ...input, quantity: 1 }).expect(409);
  await call(user, "patch", "bookings/" + id, { status: "cancelled" }).expect(
    200,
  );
  expect((await Listing.findById(l._id)).available).toBe(3);
});
it("persists favorites and restricts chat and receipts", async () => {
  const l = await Listing.findOne({ kind: "ride", archived: null });
  await call(guest, "put", "favorites/" + l.id).expect(200);
  expect((await call(guest, "get", "favorites")).body[0].listing.title).toBe(
    l.title,
  );
  await call(guest, "delete", "favorites/" + l.id).expect(200);
  const { body: c } = await call(guest, "post", "conversations", {
    listing: l.id,
  });
  const path = "messages/" + c._id;
  await call(other, "get", path).expect(403);
  await call(guest, "post", path, { text: "Hello" }).expect(200);
  await call(owner, "patch", path, {}).expect(200);
  expect((await call(guest, "get", path)).body.messages[0].read).toBeTruthy();
});
it("requires completion, unique reviews and owner cash acknowledgement", async () => {
  const l = await Listing.create({ ...item, owner: owner.id });
  const { body: b } = await call(guest, "post", "bookings", {
    listing: l.id,
    start: date(3),
    end: date(5),
    key: randomUUID(),
    total: 450,
  }).expect(201);
  const review = { booking: b._id, rating: 4, text: "Good" };
  await call(guest, "post", "reviews", review).expect(403);
  await call(owner, "patch", "bookings/" + b._id, {
    status: "confirmed",
  }).expect(200);
  await Booking.updateOne({ _id: b._id }, { start: date(-3), end: date(-1) });
  await call(owner, "patch", "bookings/" + b._id, {
    status: "completed",
  }).expect(200);
  await call(guest, "post", "reviews", review).expect(200);
  await call(guest, "post", "reviews", review).expect(409);
  expect(
    (await request(app).get("/listings/" + l.id)).body.summary.average,
  ).toBe(4);
  const path = "payments/" + (await Payment.findOne({ booking: b._id })).id;
  await call(guest, "patch", path, { action: "received" }).expect(403);
  await call(owner, "patch", path, { status: "paid" }).expect(409);
  await call(owner, "patch", path, { action: "received" }).expect(200);
  expect((await call(owner, "get", "stats")).body.received).toBe(400);
});
