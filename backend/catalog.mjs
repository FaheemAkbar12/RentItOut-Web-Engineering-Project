import multer from "multer";
import { Favorite, Notification } from "./data.mjs";
import sharp from "sharp";
import { v2 as cloud } from "cloudinary";
import { z } from "zod";
import {
  Listing,
  ListingPhoto,
  Booking,
  Review,
  User,
  Category,
  check,
  visible,
  listingInput,
  oid,
  tx,
} from "./data.mjs";
import { midnight, day, overlap, transition } from "./reservations.mjs";
const upload = multer({
  limits: { fileSize: 5 * 1024 ** 2, files: 6, fields: 24, fieldSize: 10000 },
}).array("images", 6);
export function missingStorage(env) {
  return [
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET",
  ].filter((key) => !env[key]?.trim());
}
async function image(file, photos) {
  const source = sharp(file.buffer, { limitInputPixels: 24000000 });
  const meta = await source.metadata().catch(() => null);
  check(
    meta &&
      ["jpeg", "png", "webp"].includes(meta.format) &&
      file.mimetype === "image/" + meta.format,
    400,
    "Choose JPEG, PNG or WebP",
  );
  const buffer = await source
    .rotate()
    .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
    .webp()
    .toBuffer();
  if (missingStorage(process.env).length) {
    const photo = new ListingPhoto({ data: buffer });
    photos.push(photo);
    return {
      _id: photo._id,
      url: "/listing-images/" + photo.id,
      publicId: "mongo:" + photo.id,
    };
  }
  cloud.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  return new Promise((resolve, reject) =>
    cloud.uploader
      .upload_stream({ folder: "rentitout", overwrite: false }, (err, r) =>
        err
          ? reject(err)
          : resolve({ url: r.secure_url, publicId: r.public_id }),
      )
      .end(buffer),
  );
}
export const page = (q) =>
  (z.coerce.number().int().min(1).max(10000).default(1).parse(q.page) - 1) * 12;
export const search = (s) =>
  new RegExp(
    z
      .string()
      .max(100)
      .parse(s)
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    "i",
  );
export const list = (query, q) =>
  query.sort({ _id: -1 }).skip(page(q)).limit(12);
export function catalog(app) {
  app.get("/listing-images/:id", async ({ params }, res) => {
    const photo = await ListingPhoto.findById(oid.parse(params.id));
    check(
      photo &&
        (await Listing.exists({
          _id: photo.listing,
          ...visible,
          "images._id": photo._id,
        })),
      404,
      "Photo unavailable",
    );
    res
      .set("Cross-Origin-Resource-Policy", "cross-origin")
      .set("Cache-Control", "public, max-age=3600")
      .type("image/webp")
      .send(Buffer.from(photo.data));
  });
  app.get("/categories", async (req, res) =>
    res.json(await Category.find({ hidden: { $ne: true } }).sort("name")),
  );
  app.get("/listings", async ({ query: q }, res) => {
    const kind = z.enum(["ride", "item"]).parse(q.kind),
      filter = { kind, ...visible };
    if (q.q)
      filter.$or = [
        "title",
        "description",
        "category",
        "city",
        "destination",
        ...(kind === "ride" ? ["vehicle", "amenities", "area", "dropoff"] : []),
      ].map((k) => ({ [k]: search(q.q) }));
    for (const key of ["category", "city", "destination"])
      if (q[key]) filter[key] = search(q[key]);
    const num = z.coerce.number().nonnegative();
    if (q.min || q.max)
      filter.price = {
        $gte: num.parse(q.min || 0),
        $lte: num.parse(q.max || 10000000),
      };
    if (kind === "ride") {
      const date = q.start && midnight(q.start);
      filter.departure = {
        $gt: new Date(),
        ...(date && { $gte: date, $lt: new Date(+date + day) }),
      };
      filter.available = { $gte: Math.max(1, num.parse(q.quantity || 1)) };
    } else if (q.start && q.end) {
      const start = midnight(q.start),
        end = midnight(q.end);
      check(end > start);
      filter._id = {
        $nin: await Booking.distinct("listing", {
          kind,
          ...overlap(start, end),
        }),
      };
    }
    const results = Listing.find(filter)
      .sort(
        q.sort === "low"
          ? { price: 1, _id: -1 }
          : q.sort === "high"
            ? { price: -1, _id: -1 }
            : kind === "ride" && q.sort === "soon"
              ? { departure: 1, _id: 1 }
              : { _id: -1 },
      )
      .skip(page(q))
      .limit(12)
      .lean();
    if (q.includeTotal === "1") {
      const [rows, total] = await Promise.all([
        results,
        Listing.countDocuments(filter),
      ]);
      return res.json({ rows, total });
    }
    res.json(await results);
  });
  app.get("/listings/:id", async ({ params }, res) => {
    const l = await Listing.findOne({
      _id: oid.parse(params.id),
      ...visible,
    }).lean();
    check(l, 404, "Listing unavailable");
    const filter = { listing: l._id, hidden: { $ne: true } };
    const [profile, busy, reviews, [summary]] = await Promise.all([
      User.findById(l.owner, "name image"),
      Booking.find(
        {
          listing: l._id,
          status: { $in: ["confirmed", "active"] },
          end: { $gt: new Date() },
        },
        "start end -_id",
      ),
      Review.find(filter).sort({ _id: -1 }).limit(12),
      Review.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            average: { $avg: "$rating" },
          },
        },
      ]),
    ]);
    res.json({ ...l, profile, busy, reviews, summary });
  });
}
export function manage(app) {
  app.get("/mine", async ({ user, query }, res) =>
    res.json(
      await list(
        Listing.find({
          owner: user.id,
          archived: { $ne: true },
          ...(["item", "ride"].includes(query.kind)
            ? { kind: query.kind }
            : {}),
        }),
        query,
      ),
    ),
  );
  async function write(req, res) {
    const data = listingInput.parse(req.body),
      owner = req.user._id;
    const id = req.params.id && oid.parse(req.params.id);
    const filter = { _id: id, owner, ...visible };
    const previous = id && (await Listing.findOne(filter));
    check(!id || previous?.kind === data.kind, 403);
    const removed = z
      .string()
      .max(160)
      .default("")
      .parse(req.body.remove)
      .split(",");
    const keep = previous
      ? previous.images.filter((i) => !removed.includes(i.id))
      : [];
    const files = req.files || [];
    check(
      keep.length + files.length <= 6 &&
        (data.kind === "ride" || keep.length + files.length),
      400,
      "Include one to six photos",
    );
    const added = [],
      photos = [];
    let saved;
    try {
      for (const file of files) added.push(await image(file, photos));
      saved = await tx(async (session) => {
        const l = id
          ? await Listing.findOne({
              ...filter,
              revision: previous.revision,
            }).session(session)
          : new Listing({ owner });
        check(l, 409, "Listing changed");
        if (id)
          check(
            !(await Booking.exists({
              listing: id,
              status: { $in: ["pending", "confirmed", "active"] },
            }).session(session)),
            409,
            "Resolve open bookings before editing",
          );
        l.set({
          ...data,
          available: data.seats,
          images: [...keep, ...added],
          revision: l.revision + 1,
        });
        if (id && data.kind === "ride") {
          const watchers = await Favorite.find(
            { listing: id, user: { $ne: owner } },
            "user",
          ).session(session);
          if (watchers.length)
            await Notification.insertMany(
              watchers.map(({ user }) => ({
                user,
                text: "Ride updated · " + data.title,
                link: "traveldetail.html?id=" + id,
              })),
              { session },
            );
        }
        if (photos.length)
          await ListingPhoto.insertMany(
            photos.map((p) => ({ _id: p._id, listing: l._id, data: p.data })),
            { session },
          );
        const removedIds = previous?.images
          .filter((i) => removed.includes(i.id))
          .map((i) => i._id);
        if (removedIds?.length)
          await ListingPhoto.deleteMany(
            { listing: l._id, _id: { $in: removedIds } },
            { session },
          );
        return l.save({ session });
      });
    } catch (e) {
      for (const i of added)
        if (
          !i.publicId.startsWith("mongo:") &&
          !(await Listing.exists({ "images.publicId": i.publicId }))
        )
          await cloud.uploader.destroy(i.publicId).catch(() => {});
      throw e;
    }
    res.status(id ? 200 : 201).json(saved);
  }
  app.post("/listings", upload, write);
  app.put("/listings/:id", upload, write);
  app.delete("/listings/:id", async ({ params, user }, res) =>
    res.json(
      await tx(async (session) => {
        const l = await Listing.findOneAndUpdate(
          {
            _id: oid.parse(params.id),
            owner: user.id,
            archived: { $ne: true },
          },
          { archived: true, $inc: { revision: 1 } },
          { session, returnDocument: "after" },
        );
        check(l, 403);
        const open = await Booking.find({
          listing: l.id,
          status: { $in: ["pending", "confirmed", "active"] },
        }).session(session);
        check(
          !open.length || l.kind === "ride",
          409,
          "Resolve open rentals first",
        );
        for (const b of open) await transition(b, user, "cancelled", session);
        await ListingPhoto.deleteMany({ listing: l._id }, { session });
        return l;
      }),
    ),
  );
}
