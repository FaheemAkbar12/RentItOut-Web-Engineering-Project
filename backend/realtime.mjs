import { Server } from "socket.io";
import { verifyToken } from "@clerk/express";
import { log } from "./app.mjs";
import { Notification, Conversation, User, party, oid } from "./data.mjs";
export function realtime(server, app, origins, verify = verifyToken) {
  const io = (app.locals.io = new Server(server, {
    cors: { origin: origins },
    maxHttpBufferSize: 4096,
  }));
  io.use(async (socket, next) => {
    try {
      const token = await verify(socket.handshake.auth.token, {
        secretKey: process.env.CLERK_SECRET_KEY,
        authorizedParties: origins,
      });
      if (!token.sid || !token.sub || !token.exp) throw Error();
      const user = await User.findOne({
        clerk: token.sub,
        suspended: { $ne: true },
      });
      if (!user) throw Error();
      socket.data = { id: user.id, expires: token.exp };
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });
  io.on("connection", (socket) => {
    const { id, expires } = socket.data;
    socket.join(id);
    const timer = setTimeout(
      () => socket.disconnect(),
      Math.max(0, expires * 1000 - Date.now()),
    );
    socket.on("disconnect", () => clearTimeout(timer));
    let last = 0;
    socket.on("presence", async (conversation, typing) => {
      if (Date.now() - last < 450 || !oid.safeParse(conversation).success)
        return;
      last = Date.now();
      try {
        const c = await Conversation.findOne({
          ...party(id),
          _id: conversation,
        });
        if (!c) return;
        const peer = String(c.owner.equals(id) ? c.guest : c.owner);
        socket.emit("online", conversation, io.sockets.adapter.rooms.has(peer));
        if (typing === true) io.to(peer).emit("typing", conversation);
      } catch {
        log.warn("Presence unavailable");
      }
    });
  });
  const stream = Notification.watch([{ $match: { operationType: "insert" } }]);
  stream.on("change", ({ fullDocument: n }) =>
    io.to(String(n.user)).emit("notification", n),
  );
  stream.on("error", () => log.error("Notification stream unavailable"));
  return { io, stream };
}
