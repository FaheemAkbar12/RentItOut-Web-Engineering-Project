import { navbar, accountNav } from "./navbar.js";
import { auth, api, connect } from "./api.js";
import { $, main, esc, toast } from "./ui.js";
import { detail } from "./catalog.js";
import { dashboard } from "./dashboard.js";
const page = document.body.dataset.page;
const titles = {
  home: "Rent Anything, Go Anywhere",
  index: "Rent gear and share rides in Pakistan",
  itemlisting: "Rentals",
  itemdetail: "Rental details",
  travel: "Travel Buddy",
  traveldetail: "Ride details",
  add: "List an item",
  addride: "Offer a ride",
  dashboard: "Dashboard",
  admin: "Administration",
  login: "Sign in",
  signup: "Sign up",
  404: "Page not found",
};
document.title = titles[page] + " · RentItOut";
document.documentElement.classList.toggle(
  "dark",
  localStorage.theme === "dark",
);
window.addEventListener("unhandledrejection", (e) => toast(e.reason.message));
async function start() {
  navbar(page);
  if (page === "404") {
    main.innerHTML = '<h1>Page not found</h1><a href="/">Return home</a>';
    return;
  }
  if (page === "home") (await import("./home.js")).homepage();
  if (page === "itemlisting") (await import("./rentals.js")).rentals();
  if (page === "travel") (await import("./travel.js")).travel();
  await auth();
  const clerk = window.Clerk;
  let user, socket;
  if (clerk?.session) {
    user = await api("me");
    accountNav(user);
    const logout = $("#logout");
    logout.onclick = async () => {
      logout.disabled = true;
      try {
        await clerk.signOut({ redirectUrl: location.origin + "/login.html" });
      } catch (error) {
        logout.disabled = false;
        toast(error.message);
      }
    };
    const count = async () => {
      const n = (await api("unread")).unread;
      $("#count").textContent = n;
      $("#count").hidden = !n;
      $("#alerts summary").setAttribute(
        "aria-label",
        "Notifications, " + n + " unread",
      );
    };
    $("#alerts").ontoggle = async () => {
      if (!$("#alerts").open) return;
      try {
        $("#updates").innerHTML =
          (await api("notifications"))
            .slice(0, 4)
            .map(
              (n) =>
                '<p><a href="' + esc(n.link) + '">' + esc(n.text) + "</a></p>",
            )
            .join("") || "No updates";
      } catch {
        $("#updates").textContent =
          "Could not load notifications. Reopen to retry.";
      }
    };
    socket = connect();
    socket.on("connect", count);
    socket.on("notification", (n) => {
      toast(n.text);
      count();
    });
    clerk.addListener(({ session }) => {
      if (!session && !logout.disabled) location.replace("login.html");
    });
  } else accountNav();
  if (["add", "addride", "dashboard", "admin"].includes(page) && !user)
    return location.replace("login.html");
  if (page === "admin" && !user.admin)
    throw Error("Administrator access required");
  if (["dashboard", "admin"].includes(page))
    return dashboard(user, socket, page === "admin");
  if (["add", "addride"].includes(page))
    return (await import("./editor.js")).editor(page === "addride");
  if (page.endsWith("detail")) return detail(user);
}
start().catch((e) => {
  if (page === "index") {
    accountNav();
    return;
  }
  if (main.matches(".market-home,.rentals-page")) {
    toast(e.message);
    return;
  }
  main.innerHTML =
    "<h1>Unable to open this page</h1><p>" +
    esc(e.message) +
    '</p><a href="/">Return home</a>';
});
