import { $, esc } from "./ui.js";

const paths = {
  upload: "M12 16V3m-5 5 5-5 5 5M3 15v5h18v-5",
  photo:
    "M3 4h18v16H3z M3 17l5-5 4 4 4-5 5 6 M10 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0",
  wallet:
    "M20 8V6H5a2 2 0 0 1 0-4h13v4M3 4v15a2 2 0 0 0 2 2h15v-6m1-5h-5a3 3 0 0 0 0 6h5z",
  star: "M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z",
  swap: "M3 8h18l-5-5m5 13H3l5 5",
  sliders:
    "M3 6h4m4 0h10M3 18h10m4 0h4M9 4a2 2 0 1 1 0 4 2 2 0 1 1 0-4zm6 12a2 2 0 1 1 0 4 2 2 0 1 1 0-4z",
  close: "M6 6l12 12M6 18 18 6",

  arrow: "M4 12h16m-6-6 6 6-6 6",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  calendar: "M4 5h16v16H4zM4 10h16M8 3v4m8-4v4",

  mountain: "M1 20 10 4l5 9 3-5 5 12H1Z M7 10l3 2 2-3",
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z",
  box: "M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5",
  car: "M3 17v-5l3-7h12l3 7v5H3z M3 11h18 M6 14h1m10 0h1 M5 17v3m14-3v3",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  plus: "M12 5v14 M5 12h14",
  down: "m6 9 6 6 6-6",
  moon: "M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  bell: "M5 10a7 7 0 0 1 14 0c0 6 2 6 2 8H3c0-2 2-2 2-8 M10 21q2 2 4 0",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0",
  mail: "M3 4h18v13H9l-6 4z M7 9h10m-10 4h6",
  exit: "M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5",
  heart: "M12 21 3 12C-2 5 7 0 12 6c5-6 14-1 9 6Z",
};
export function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
function link(href, label, symbol, active = false) {
  return `<a href="${href}" ${active ? 'aria-current="page"' : ""}>${icon(symbol)}${label}</a>`;
}
export function navbar(page) {
  const header = $("header");
  header.className = "site-header";
  header.innerHTML = `<div class="bar">
 <a class="brand" href="/" aria-label="RentItOut home">${icon("mountain")}<span>Rent<b>It</b>Out</span></a>
 <nav aria-label="Main" class="primary">
 ${link("/", "Home", "home", ["index", "home"].includes(page))}
 ${link("itemlisting.html", "Rentals", "box", ["itemlisting", "itemdetail"].includes(page))}
 ${link("travel.html", "Travel", "car", ["travel", "traveldetail"].includes(page))}
 ${link("dashboard.html", "Dashboard", "grid", page === "dashboard")}
 <details class="create"><summary>${icon("plus")}Create${icon("down")}</summary>
 <div class="flyout">${link("add.html", "List an item", "box", page === "add")}${link("addride.html", "Offer a ride", "car", page === "addride")}</div></details>
 </nav>
 <div class="utilities"><button id="theme" aria-label="Toggle dark mode"></button><nav aria-label="Account" id="account"></nav></div></div>`;
  const theme = $("#theme");
  function syncTheme() {
    const dark = document.documentElement.classList.contains("dark");
    theme.innerHTML = icon(dark ? "sun" : "moon");
    theme.setAttribute("aria-pressed", String(dark));
  }
  syncTheme();
  theme.onclick = () => {
    localStorage.theme = document.documentElement.classList.toggle("dark")
      ? "dark"
      : "light";
    syncTheme();
  };
  function dismiss(event) {
    for (const menu of header.querySelectorAll("details[open]")) {
      if (!menu.contains(event.target)) menu.open = false;
    }
  }
  document.addEventListener("click", dismiss);
  document.addEventListener("focusin", dismiss);
  header.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const menu = header.querySelector("details[open]");
    if (menu) {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  });
}
export function accountNav(user) {
  const account = $("#account");
  if (!user) {
    account.innerHTML =
      '<a href="login.html">Sign in</a><a class="cta" href="signup.html">Sign up</a>';
    return;
  }
  account.innerHTML = `<details id="alerts"><summary aria-label="Notifications" title="Notifications">${icon("bell")}<span id="count" aria-live="polite"></span></summary>
 <div class="flyout"><strong>Notifications</strong><div id="updates" aria-live="polite">Loading…</div><a href="dashboard.html#notifications">View all notifications</a></div></details>
 <details class="profile"><summary aria-label="Account menu"><span class="initial">${esc(user.name.trim().charAt(0).toUpperCase() || "U")}</span>${icon("down")}</summary>
 <div class="flyout"><strong>${esc(user.name)}</strong>
 ${link("dashboard.html#profile", "Profile", "user")}
 ${link("dashboard.html#messages", "Messages", "mail")}
 ${link("dashboard.html#favorites", "Favorites", "heart")}
 ${user.admin ? link("admin.html", "Admin", "grid", document.body.dataset.page === "admin") : ""}
 <button class="compact-logout">${icon("exit")}Sign out</button></div></details>
 <button id="logout">${icon("exit")}Sign out</button>`;
  $(".compact-logout").onclick = () => $("#logout").click();
}
