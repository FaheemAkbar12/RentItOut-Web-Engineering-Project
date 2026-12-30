import "./dashboard.css";
import { icon } from "./navbar.js";
import { api } from "./api.js";
import {
  $,
  main,
  esc,
  params,
  card,
  field,
  money,
  when,
  values,
  submit,
  toast,
  pager,
  confirmAction,
} from "./ui.js";
const action = (label, path, method = "PATCH", body = {}) =>
  '<button data-request="' +
  esc(JSON.stringify({ path, method, body })) +
  '">' +
  esc(label) +
  "</button>";
const metrics = (stats) =>
  '<div class="cards">' +
  Object.entries(stats)
    .map(
      ([k, v]) =>
        '<article class="capitalize">' +
        esc(k) +
        "<h2>" +
        (k === "received" ? money(v) : v) +
        "</h2></article>",
    )
    .join("") +
  "</div>";
const feedback = (r) =>
  '<form class="review" data-id="' +
  r._id +
  '">' +
  field(
    "rating",
    "Stars",
    "number",
    r.rating || 5,
    'required min="1" max="5"',
  ) +
  field("text", "Feedback", "textarea", r.text) +
  "<button>Save review</button></form>";
const bookingTime = (value) => when(value).replace(", ", "<br>");
function booking(b, user) {
  const owner = b.owner === user._id,
    pending = b.status === "pending",
    confirmed = b.status === "confirmed";
  const statuses = [];
  if (pending && owner) statuses.push("confirmed", "rejected");
  if (pending || (confirmed && Date.parse(b.start) > Date.now()))
    statuses.push("cancelled");
  if (
    owner &&
    confirmed &&
    Date.parse(b.start) <= Date.now() &&
    Date.parse(b.end) > Date.now()
  )
    statuses.push("active");
  if (
    owner &&
    (confirmed || b.status === "active") &&
    Date.parse(b.end) <= Date.now()
  )
    statuses.push("completed");
  if (pending && Date.parse(b.start) + 86400000 < Date.now())
    statuses.push("expired");
  const ride = b.kind === "ride";
  const unit = ride ? "seat" : "day";
  return (
    `<div class="booking-top">
  <span class="dash-icon">${icon(ride ? "car" : "box")}</span>
  <div><small>${owner ? "Incoming" : "Outgoing"} · ${ride ? "Ride" : "Rental"}</small><h3>${esc(b.title)}</h3></div>
  <span class="booking-state" data-state="${esc(b.status)}">${esc(b.status)}</span></div>
  <div class="booking-body">
  <div><small>${ride ? "Departure" : "Start"} (PKT)</small>${bookingTime(b.start)}</div>
  <div><small>${ride ? "Arrival" : "Return"} (PKT)</small>${bookingTime(b.end)}</div>
  <div><small>${ride ? "Seats" : "Duration"}</small>${b.quantity} ${unit}${b.quantity === 1 ? "" : "s"}</div>
  <div><small>Total</small><strong>${money(b.total)}</strong>${b.deposit ? "<small>Includes " + money(b.deposit) + " deposit</small>" : ""}</div>
  </div>
  <div class="booking-bottom"><small>Booking ID · ${esc(b._id)}</small>` +
    statuses
      .map((status) =>
        action(
          {
            confirmed: "Accept",
            cancelled: "Cancel",
            rejected: "Reject",
            active: "Start",
            completed: "Complete",
            expired: "Expire",
          }[status],
          "bookings/" + b._id,
          "PATCH",
          { status },
        ),
      )
      .join("") +
    "</div>" +
    (!owner && b.status === "completed" ? feedback(b) : "")
  );
}
function listing(r) {
  const ride = r.kind === "ride";
  const state = r.hidden
    ? "Hidden"
    : ride && Date.parse(r.departure) <= Date.now()
      ? "Departed"
      : ride && !r.available
        ? "Full"
        : "Published";
  return `<a class="owned-link" href="${ride ? "traveldetail" : "itemdetail"}.html?id=${r._id}">
 <div class="owned-image">${r.images?.[0] ? '<img loading="lazy" alt="" src="' + esc(r.images[0].url) + '">' : icon(ride ? "car" : "box")}<span>${state}</span></div>
 <div class="owned-copy"><small>${ride ? "Ride · " + esc(r.vehicle) : "Rental · " + esc(r.category)}</small>
 <h3>${esc(r.title)}</h3><p>${esc(r.city)}${ride ? " → " + esc(r.destination) : " · " + esc(r.area)}</p>
 <p>${ride ? when(r.departure) + " PKT · " + r.available + " left" : esc(r.condition)}</p>
 <strong>${money(r.price)}</strong> / ${ride ? "seat" : "day"}</div></a>
 <div class="owned-actions"><a href="${ride ? "addride" : "add"}.html?id=${r._id}">Edit</a>
 ${action(ride ? "Cancel ride and reservations" : "Archive", "listings/" + r._id, "DELETE")}</div>`;
}
function row(tab, r, user, admin) {
  const id = r._id;
  if (admin) {
    const key = {
      users: "suspended",
      listings: "hidden",
      reviews: "hidden",
      reports: "resolved",
      categories: "hidden",
    }[tab];
    return (
      Object.entries(r)
        .filter(([k, v]) => k !== "__v" && typeof v !== "object")
        .map(([k, v]) => "<p><b>" + esc(k) + "</b> " + esc(v) + "</p>")
        .join("") +
      (key && !r.admin
        ? action(
            (r[key] ? "Undo " : "Set ") + key,
            "admin/" + tab + "/" + id,
            "PATCH",
            { value: !r[key] },
          )
        : "") +
      (tab === "bookings" && ["pending", "confirmed"].includes(r.status)
        ? action("Cancel", "bookings/" + id, "PATCH", { status: "cancelled" })
        : "")
    );
  }
  switch (tab) {
    case "mine":
      return listing(r);
    case "bookings":
      return booking(r, user);
    case "reviews":
      return feedback(r) + action("Delete", "reviews/" + id, "DELETE");
    case "favorites":
      return r.listing
        ? card(r.listing) +
            action("Remove", "favorites/" + r.listing._id, "DELETE")
        : "Unavailable";
    case "notifications":
      return (
        '<a href="' +
        esc(r.link) +
        '">' +
        esc(r.text) +
        "</a> · " +
        when(r.createdAt) +
        (r.read ? "" : action("Mark read", "notifications/" + id))
      );
    case "messages":
      return (
        '<a href="?chat=' +
        id +
        '#messages">' +
        esc(r.title) +
        " · " +
        r.unread +
        " unread</a>"
      );
    case "payments":
      return (
        "<h3>Cash · " +
        r.status +
        " · " +
        money(r.amount) +
        "</h3><p>Booking " +
        r.booking +
        " · Deposit " +
        money(r.deposit) +
        (r.returned ? " returned" : "") +
        "</p>" +
        (r.owner === user._id
          ? '<div class="row">' +
            (r.status === "pending"
              ? action("Record cash received", "payments/" + id, "PATCH", {
                  action: "received",
                })
              : r.status === "paid"
                ? action("Record full refund", "payments/" + id, "PATCH", {
                    action: "refund",
                  }) +
                  (r.deposit && !r.returned
                    ? action(
                        "Record deposit returned",
                        "payments/" + id,
                        "PATCH",
                        { action: "return" },
                      )
                    : "")
                : "") +
            "</div>"
          : "")
      );
  }
}
async function chat(user, socket) {
  const id = params.get("chat");
  if (!/^[a-f0-9]{24}$/.test(id)) return;
  const path = "messages/" + id;
  $("#chat").innerHTML =
    '<section><small id="presence"></small><div id="thread"></div><form id="send">' +
    field("text", "Message") +
    "<button>Send</button></form></section>";
  let page = 1;
  async function refresh() {
    const { messages } = await api(path + "?page=" + page);
    $("#thread").innerHTML =
      messages
        .reverse()
        .map(
          (m) =>
            "<p><b>" +
            (m.sender === user._id ? "You" : "Them") +
            "</b> " +
            esc(m.text) +
            " <small>" +
            when(m.createdAt) +
            (m.read ? " · Read" : "") +
            "</small></p>",
        )
        .join("") + pager(page, messages.length === 12);
    if (messages.some((m) => !m.read && m.sender !== user._id))
      await api(path, "PATCH", {});
  }
  $("#thread").onclick = (e) => {
    if (e.target.dataset.pageTo) {
      page = +e.target.dataset.pageTo;
      refresh();
    }
  };
  submit("#send", async (f) => {
    await api(path, "POST", values(f));
    f.reset();
    page = 1;
    await refresh();
  });
  const presence = () => socket.emit("presence", id, false);
  socket.on("connect", () => {
    presence();
    refresh();
  });
  socket.on("notification", (n) => {
    if (n.link.includes(id)) refresh();
  });
  socket.on("receipt", (c) => {
    if (c === id) refresh();
  });
  socket.on("online", (c, v) => {
    if (c === id) $("#presence").textContent = v ? "Online" : "Offline";
  });
  socket.on("typing", (c) => {
    if (c === id) $("#presence").textContent = "Typing…";
  });
  $("#send").oninput = () => socket.emit("presence", id, true);
  setInterval(presence, 4000);
  presence();
  await refresh();
}
function overview(user, s) {
  const cards = [
    [
      "bookings",
      "calendar",
      "Bookings",
      s.bookings,
      s.active + " active · " + s.completed + " completed",
    ],
    [
      "mine",
      "box",
      "My listings",
      s.listings + s.rides,
      s.listings +
        (s.listings === 1 ? " rental · " : " rentals · ") +
        s.rides +
        (s.rides === 1 ? " ride" : " rides"),
    ],
    ["payments", "wallet", "Cash received", money(s.received), "View payments"],
    ["notifications", "bell", "Unread alerts", s.unread, "View notifications"],
  ];
  return `<div class="dash-intro"><div><p>My dashboard</p><h1>Welcome, ${esc(user.name)}</h1></div>
 <div class="row"><a href="add.html">${icon("plus")}List an item</a><a href="addride.html">${icon("car")}Offer a ride</a></div></div>
 <div class="dash-stats">${cards.map(([target, symbol, title, count, detail]) => `<a href="dashboard.html#${target}"><span class="dash-icon">${icon(symbol)}</span>${title}<strong>${count}</strong><small>${detail}</small></a>`).join("")}</div>`;
}
export async function dashboard(user, socket, admin) {
  const tabs = admin
    ? [
        "users",
        "listings",
        "bookings",
        "reviews",
        "reports",
        "categories",
        "payments",
        "audit",
      ]
    : [
        "bookings",
        "mine",
        "favorites",
        "messages",
        "notifications",
        "reviews",
        "payments",
        "profile",
      ];
  const tab = tabs.find((t) => "#" + t === location.hash) || tabs[0],
    prefix = admin ? "admin/" : "";
  window.onhashchange = () => location.reload();
  const stats = await api(prefix + "stats");
  if (!admin) main.classList.add("account-page");
  const symbols = {
    bookings: "calendar",
    mine: "box",
    favorites: "heart",
    messages: "mail",
    notifications: "bell",
    reviews: "star",
    payments: "wallet",
    profile: "user",
  };
  const label = (t) =>
    t === "mine" ? "My listings" : t[0].toUpperCase() + t.slice(1);
  main.innerHTML = `${admin ? "<h1>Administration</h1>" + metrics(stats) : overview(user, stats)}
 <div class="dash-layout"><nav class="dashboard-tabs" aria-label="Dashboard sections">
 ${tabs.map((t) => `<a ${t === tab ? 'aria-current="page"' : ""} href="${location.pathname}#${t}">${admin ? "" : icon(symbols[t])}${label(t)}</a>`).join("")}</nav>
 <div class="dash-content" data-tab="${tab}"><h2>${label(tab)}</h2><div id="chat"></div><div id="tools"></div><div id="rows" aria-live="polite"></div></div></div>`;
  if (!admin) {
    const select = document.createElement("select");
    select.className = "dash-switch";
    select.setAttribute("aria-label", "Dashboard section");
    for (const t of tabs) select.add(new Option(label(t), t, false, t === tab));
    select.onchange = () => location.assign("dashboard.html#" + select.value);
    $(".dash-layout").prepend(select);
  }
  if (!admin && tab === "mine") {
    $("#tools").innerHTML =
      '<form id="history"><label>Listing type<select name="kind"><option value="">All listings</option><option value="item">Rentals</option><option value="ride">Rides</option></select></label><button>Filter</button></form>';
    submit("#history", () => load());
  }
  if (tab === "profile") {
    $("#tools").innerHTML =
      '<button id="settings">Profile photo and account settings</button><form id="phone">' +
      field("phone", "Pakistan mobile", "tel", user.phone) +
      "<button>Save phone</button></form>";
    $("#settings").onclick = () => window.Clerk.openUserProfile();
    submit("#phone", async (f) => {
      await api("profile", "PATCH", values(f));
      toast("Phone saved");
    });
    return;
  }
  let q = "";
  if (admin) {
    $("#tools").innerHTML =
      '<form id="filter">' +
      field("q", "Search", "search", "", "") +
      "<button>Apply</button></form>" +
      (tab === "categories"
        ? '<form id="category">' +
          field("name", "Category") +
          "<button>Add</button></form>"
        : "");
    submit("#filter", (f) => {
      q = values(f).q;
      return load();
    });
    if (tab === "categories")
      submit("#category", async (f) => {
        await api("admin/categories", "POST", values(f));
        f.reset();
        await load();
      });
  } else if (tab === "notifications")
    $("#tools").innerHTML = action("Mark all read", "notifications/all");
  if (!admin && tab === "bookings") {
    $("#tools").innerHTML =
      '<form id="history"><label>Type<select name="kind"><option value="">All</option><option value="item">Rentals</option><option value="ride">Rides</option></select></label><label>Direction<select name="side"><option value="">Both</option><option value="incoming">Incoming</option><option value="outgoing">Outgoing</option></select></label><label>Status<select name="status"><option value="">All</option>' +
      [
        "pending",
        "confirmed",
        "active",
        "completed",
        "cancelled",
        "rejected",
        "expired",
      ]
        .map((s) => "<option>" + s + "</option>")
        .join("") +
      "</select></label><button>Filter</button></form>";
    submit("#history", () => load());
  }
  if (tab === "messages") await chat(user, socket);
  async function load(page = 1) {
    const rows = await api(
      prefix +
        (tab === "messages" ? "conversations" : tab) +
        "?" +
        new URLSearchParams({
          page,
          q,
          ...($("#history") ? values($("#history")) : {}),
        }),
    );
    const filtered =
      $("#history") && Object.values(values($("#history"))).some(Boolean);
    let empty = "Nothing here yet.";
    if (!admin && ["mine", "bookings"].includes(tab)) {
      empty = `<div class="dash-empty">${icon(symbols[tab])}<h3>${filtered ? "No matching results" : tab === "mine" ? "You have no listings yet." : "You have no bookings yet."}</h3>
      ${filtered ? '<button id="clear-history">Clear filters</button>' : tab === "mine" ? '<a href="add.html">List an item</a><a href="addride.html">Offer a ride</a>' : '<a href="itemlisting.html">Browse rentals</a><a href="travel.html">Find a ride</a>'}</div>`;
    }
    $("#rows").innerHTML =
      (rows.length
        ? rows
            .map((r) => "<article>" + row(tab, r, user, admin) + "</article>")
            .join("")
        : empty) +
      (page > 1 || rows.length === 12 ? pager(page, rows.length === 12) : "");
    if ($("#clear-history"))
      $("#clear-history").onclick = () => {
        $("#history").reset();
        load();
      };
    document.querySelectorAll(".review").forEach((f) => {
      f.id = "review" + f.dataset.id;
      submit("#" + f.id, async (form) => {
        const edit = tab === "reviews";
        await api(
          edit ? "reviews/" + f.dataset.id : "reviews",
          edit ? "PUT" : "POST",
          { ...values(form), booking: f.dataset.id },
        );
        toast("Review saved");
        if (!edit) form.remove();
      });
    });
  }
  main.onclick = async (e) => {
    const d = e.target.dataset;
    if (d.pageTo && e.target.closest("#rows")) await load(+d.pageTo);
    if (d.request && (await confirmAction(e.target.textContent + "?"))) {
      const { path, method, body } = JSON.parse(d.request);
      await api(path, method, body);
      location.reload();
    }
  };
  await load();
}
