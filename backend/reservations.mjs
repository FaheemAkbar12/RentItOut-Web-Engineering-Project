import { z } from "zod";
import {
  Listing,
  Booking,
  Payment,
  check,
  notify,
  tx,
  oid,
  seats,
  visible,
  Audit,
} from "./data.mjs";
export const day = 86400000;
export const midnight = (s) =>
  new Date(z.iso.date().parse(s) + "T00:00:00+05:00");
export const overlap = (start, end) => ({
  status: { $in: ["confirmed", "active"] },
  start: { $lt: end },
  end: { $gt: start },
});
const rate = z.coerce.number().min(0).max(100).default(0);
const feeRate = rate.parse(process.env.SERVICE_FEE_PERCENT),
  taxRate = rate.parse(process.env.TAX_PERCENT);
export function calculate(l, input, now = Date.now()) {
  let start = l.departure,
    end = l.arrival,
    quantity;
  if (l.kind === "ride") {
    quantity = seats.parse(input.quantity);
    check(start > now && quantity <= l.available, 409, "Ride unavailable");
  } else {
    start = midnight(input.start);
    end = midnight(input.end);
    quantity = (end - start) / day;
    check(
      quantity > 0 && quantity <= 365 && start.getTime() + day > now,
      400,
      "Choose current or future dates, up to 365 days",
    );
  }
  const base = l.price * quantity,
    fee = Math.round((base * feeRate) / 100),
    tax = Math.round((base * taxRate) / 100),
    deposit = l.deposit || 0;
  return {
    start,
    end,
    quantity,
    base,
    fee,
    tax,
    deposit,
    total: base + fee + tax + deposit,
  };
}
export async function reserve(guest, input, submit) {
  const listing = oid.parse(input.listing),
    key = submit ? z.uuid().parse(input.key) : undefined;
  return tx(async (session) => {
    if (submit) {
      const old = await Booking.findOne({ guest, key }).session(session);
      if (old) {
        check(old.listing.equals(listing), 409);
        return old;
      }
    }
    const filter = { _id: listing, ...visible };
    const l = await (
      submit
        ? Listing.findOneAndUpdate(
            filter,
            { $inc: { revision: 1 } },
            { returnDocument: "after" },
          )
        : Listing.findOne(filter)
    ).session(session);
    check(l, 404);
    check(!l.owner.equals(guest), 403, "You own this listing");
    const q = calculate(l, input);
    const ride = l.kind === "ride";
    const conflict = ride
      ? { guest, status: { $in: ["confirmed", "active"] } }
      : overlap(q.start, q.end);
    check(
      !(await Booking.exists({ listing, ...conflict }).session(session)),
      409,
      "Already reserved",
    );
    if (!submit) return q;
    check(input.total === q.total, 409, "Price changed. Request a new quote.");
    if (ride) {
      l.available -= q.quantity;
      await l.save({ session });
    }
    const b = await new Booking({
      ...q,
      guest,
      listing,
      key,
      owner: l.owner,
      title: l.title,
      kind: l.kind,
      status: ride ? "confirmed" : "pending",
    }).save({ session });
    await new Payment({
      booking: b.id,
      guest,
      owner: l.owner,
      amount: q.total - q.deposit,
      deposit: q.deposit,
    }).save({ session });
    await notify(
      l.owner,
      (ride ? "Seats reserved on " : "New request for ") + l.title,
      session,
    );
    return b;
  });
}
export async function transition(b, user, status, session) {
  check(b, 404);
  const owner = b.owner.equals(user._id),
    guest = b.guest.equals(user._id);
  check(owner || guest || user.admin, 403);
  const ride = b.kind === "ride",
    now = Date.now();
  const pending = b.status === "pending",
    confirmed = b.status === "confirmed";
  const valid = {
    confirmed: pending && owner && b.start.getTime() + day > now,
    rejected: pending && owner,
    expired: pending && b.start.getTime() + day <= now,
    cancelled: pending || (confirmed && b.start > now),
    active: confirmed && owner && b.start <= now && b.end > now,
    completed: (confirmed || b.status === "active") && owner && b.end <= now,
  };
  check(
    Object.hasOwn(valid, status) && valid[status],
    409,
    "Transition unavailable",
  );
  const l = await Listing.findByIdAndUpdate(
    b.listing,
    { $inc: { revision: 1 } },
    { session, returnDocument: "after" },
  );
  if (status === "confirmed") {
    check(
      !l.archived &&
        !l.hidden &&
        !(await Booking.exists({
          listing: l._id,
          ...overlap(b.start, b.end),
        }).session(session)),
      409,
      "Unavailable dates",
    );
  }
  if (ride && status === "cancelled") {
    l.available += b.quantity;
    await l.save({ session });
  }
  if (["cancelled", "expired", "rejected"].includes(status))
    await Payment.updateOne(
      { booking: b._id, status: "pending" },
      { $set: { status: "cancelled" } },
      { session },
    );
  b.status = status;
  await b.save({ session });
  if (!owner && !guest)
    await new Audit({ actor: user._id, target: b.id, action: status }).save({
      session,
    });
  for (const recipient of [b.owner, b.guest])
    if (!recipient.equals(user._id))
      await notify(recipient, b.title + " · " + status, session);
  return b;
}
