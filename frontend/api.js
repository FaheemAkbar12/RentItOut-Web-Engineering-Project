import { io } from "socket.io-client";
const base = import.meta.env.VITE_API_URL;
export async function auth(localization) {
  const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
    host = import.meta.env.VITE_CLERK_DOMAIN;
  if (!key || !host) return;
  for (const path of [
    "ui@1/dist/ui.browser.js",
    "clerk-js@6/dist/clerk.browser.js",
  ]) {
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.crossOrigin = "anonymous";
      s.dataset.clerkPublishableKey = key;
      s.src = "https://" + host + "/npm/@clerk/" + path;
      s.onload = resolve;
      s.onerror = () => reject(Error("Unable to load sign-in"));
      document.head.append(s);
    });
  }
  await window.Clerk.load({
    localization,
    ui: { ClerkUI: window.__internal_ClerkUICtor },
  });
}
export async function api(path, method = "GET", data, signal) {
  if (!base) throw Error("Configure VITE_API_URL");
  const headers = {},
    token = await window.Clerk?.session?.getToken();
  if (token) headers.Authorization = "Bearer " + token;
  const form = data instanceof FormData;
  if (data && !form) headers["Content-Type"] = "application/json";
  const timeout = AbortSignal.timeout(form ? 120000 : 18000);
  const r = await fetch(base + "/" + path, {
    method,
    headers,
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    body: data == null ? undefined : form ? data : JSON.stringify(data),
  });
  if (r.status === 401) {
    if (window.Clerk?.session)
      await window.Clerk.signOut({
        redirectUrl: location.origin + "/login.html",
      });
    else if (location.pathname !== "/login.html") location.assign("login.html");
    throw Error("Please sign in");
  }
  const result = JSON.parse(await r.text(), (key, value) =>
    key === "url" &&
    typeof value === "string" &&
    /^\/listing-images\/[a-f0-9]{24}$/.test(value)
      ? base.replace(/\/$/, "") + value
      : value,
  );
  if (!r.ok) throw Error(result.error || "Request failed");
  return result;
}
export function connect() {
  const socket = io(base, {
    auth: async (done) =>
      done({ token: await window.Clerk.session?.getToken() }),
  });
  socket.on("disconnect", (reason) => {
    if (reason === "io server disconnect" && window.Clerk.session)
      setTimeout(() => socket.connect(), 600);
  });
  return socket;
}
