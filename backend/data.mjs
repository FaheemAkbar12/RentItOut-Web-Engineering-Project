import db from "mongoose";
import { z } from "zod";
const required = (type) => ({ type, required: true });
const str = required(String),
  id = required(db.Schema.Types.ObjectId),
  date = required(Date);
function model(name, fields, indexes = []) {
  const schema = new db.Schema(fields, {
    timestamps: true,
    optimisticConcurrency: true,
  });
  for (const [keys, options] of indexes) schema.index(keys, options);
  return db.model(name, schema, "market_" + name.toLowerCase());
}
const unique = { unique: true };
export const User = model("User", {
  clerk: { ...str, unique: true },
  name: str,
  image: String,
  phone: String,
  admin: { type: Boolean, default: false },
  suspended: Boolean,
});
export const ListingPhoto = model(
  "ListingPhoto",
  {
    listing: id,
    data: required(Buffer),
  },
  [[{ listing: 1 }]],
);
export const Listing = model(
  "Listing",
  {
    kind: { type: String, enum: ["ride", "item"], required: true },
    owner: id,
    title: str,
    description: str,
    price: { type: Number, min: 1, required: true },
    city: str,
    area: str,
    condition: String,
    category: String,
    deposit: Number,
    policies: String,
    destination: String,
    dropoff: String,
    departure: Date,
    arrival: Date,
    vehicle: String,
    amenities: String,
    seats: Number,
    available: Number,
    images: [{ url: str, publicId: str }],
    archived: Boolean,
    hidden: Boolean,
    revision: { type: Number, default: 0 },
  },
  [
    [{ kind: 1, createdAt: -1 }],
    [{ owner: 1 }],
    [{ departure: 1, available: 1 }],
  ],
);
export const Booking = model(
  "Booking",
  {
    listing: id,
    owner: id,
    guest: id,
    key: str,
    title: str,
    kind: str,
    start: date,
    end: date,
    quantity: Number,
    base: Number,
    fee: Number,
    tax: Number,
    deposit: Number,
    total: Number,
    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "active",
        "completed",
        "cancelled",
        "rejected",
        "expired",
      ],
      required: true,
    },
  },
  [
    [{ guest: 1, key: 1 }, unique],
    [{ listing: 1, status: 1, start: 1, end: 1 }],
    [{ owner: 1, createdAt: -1 }],
  ],
);
export const Payment = model("Payment", {
  booking: { ...id, unique: true },
  owner: id,
  guest: id,
  amount: Number,
  deposit: Number,
  returned: Boolean,
  provider: {
    type: String,
    enum: ["cash", "jazzcash", "easypaisa"],
    default: "cash",
  },
  status: {
    type: String,
    enum: ["pending", "paid", "failed", "refunded", "cancelled"],
    default: "pending",
  },
});
export const Review = model(
  "Review",
  {
    booking: { ...id, unique: true },
    author: id,
    listing: id,
    rating: { type: Number, min: 1, max: 5 },
    text: str,
    hidden: Boolean,
  },
  [[{ listing: 1 }]],
);
export const Favorite = model(
  "Favorite",
  { user: id, listing: { ...id, ref: "Listing" } },
  [[{ user: 1, listing: 1 }, unique]],
);
export const Conversation = model(
  "Conversation",
  { guest: id, owner: id, listing: id, title: str },
  [[{ guest: 1, listing: 1 }, unique], [{ owner: 1 }]],
);
export const Message = model(
  "Message",
  { conversation: id, sender: id, recipient: id, text: str, read: Date },
  [[{ conversation: 1, _id: -1 }], [{ recipient: 1, read: 1 }]],
);
export const Notification = model(
  "Notification",
  { user: id, text: str, link: str, read: Boolean },
  [[{ user: 1, createdAt: -1 }]],
);
export const Category = model("Category", {
  name: { ...str, unique: true },
  hidden: Boolean,
});
export const Report = model("Report", {
  author: id,
  review: id,
  text: str,
  resolved: Boolean,
});
export const Audit = model("Audit", { actor: id, action: str, target: id });
export const check = (ok, status = 400, message = "Invalid request") => {
  if (!ok) throw Object.assign(new Error(message), { status, expose: true });
};
export const oid = z.string().regex(/^[a-f\d]{24}$/);
export const short = z.string().trim().min(1).max(100),
  long = z.string().trim().min(1).max(2000);
const item = {
  title: short,
  description: long,
  city: short,
  area: short,
  price: z.coerce.number().int().positive().max(10000000),
};
const time = z.iso
  .datetime({ local: true })
  .refine((v) => !v.endsWith("Z"))
  .transform((v) => new Date(v + "+05:00"));
export const seats = z.coerce.number().int().min(1).max(60);
export const listingInput = z
  .discriminatedUnion("kind", [
    z.object({
      ...item,
      kind: z.literal("item"),
      condition: short,
      category: short,
      deposit: z.coerce.number().int().min(0).max(10000000),
      policies: long,
    }),
    z.object({
      ...item,
      kind: z.literal("ride"),
      destination: short,
      dropoff: short,
      departure: time,
      arrival: time,
      vehicle: short,
      amenities: long,
      seats,
    }),
  ])
  .refine(
    (v) =>
      v.kind === "item" ||
      (v.departure > Date.now() && v.arrival > v.departure),
    "Check departure and arrival",
  );
export const tx = (fn) => db.connection.transaction(fn);
export async function notify(
  user,
  text,
  session,
  link = "dashboard.html#bookings",
) {
  await new Notification({ user, text, link }).save({ session });
}
export const party = (u) => ({ $or: [{ owner: u }, { guest: u }] });
export const visible = { hidden: { $ne: true }, archived: { $ne: true } };
