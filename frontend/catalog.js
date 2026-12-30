import { api } from "./api.js";
import {
  $,
  main,
  esc,
  id,
  params,
  card,
  field,
  money,
  when,
  local,
  values,
  submit,
  toast,
  confirmAction,
} from "./ui.js";
export const cities =
  '<datalist id="cities">' +
  [
    "Karachi",
    "Lahore",
    "Islamabad",
    "Peshawar",
    "Quetta",
    "Multan",
    "Rawalpindi",
    "Faisalabad",
  ]
    .map((c) => "<option>" + c + "</option>")
    .join("") +
  "</datalist>";
export async function categories() {
  return (
    '<datalist id="categories">' +
    (await api("categories"))
      .map((c) => "<option>" + esc(c.name) + "</option>")
      .join("") +
    "</datalist>"
  );
}
function calendar(busy) {
  const form = $("#reserve"),
    start = form.elements.start,
    end = form.elements.end;
  const today = local(Date.now()).slice(0, 10);
  const blocked = busy.map((b) => [
    local(b.start).slice(0, 10),
    local(b.end).slice(0, 10),
  ]);
  const panel = document.createElement("section");
  form.before(panel);
  let month = new Date(today.slice(0, 7) + "-01T00:00:00Z");
  const iso = (d) => d.toISOString().slice(0, 10);
  function render() {
    const first = month.getUTCDay();
    const days = new Date(
      Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0),
    ).getUTCDate();
    panel.innerHTML =
      '<nav><button aria-label="Previous month" data-shift="-1">‹</button><strong>' +
      month.toLocaleDateString("en-PK", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }) +
      '</strong><button aria-label="Next month" data-shift="1">›</button></nav><p>Choose the first day, then set the return date below. Crossed-out dates are unavailable.</p><div class="calendar">' +
      ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]
        .map((s) => "<b>" + s + "</b>")
        .join("") +
      "<span></span>".repeat(first) +
      Array.from({ length: days }, (_, n) => {
        const d = iso(new Date(+month + n * 86400000));
        const disabled = d < today || blocked.some(([a, b]) => a <= d && d < b);
        return (
          '<button data-date="' +
          d +
          '" aria-label="' +
          d +
          '" aria-pressed="' +
          (d === start.value) +
          '" ' +
          (disabled ? "disabled" : "") +
          ">" +
          (n + 1) +
          "</button>"
        );
      }).join("") +
      "</div>";
  }
  panel.onclick = (e) => {
    const { date, shift } = e.target.dataset;
    if (shift) month.setUTCMonth(month.getUTCMonth() + Number(shift));
    if (date) {
      start.value = date;
      start.dispatchEvent(new Event("input", { bubbles: true }));
      end.focus();
    }
    render();
  };
  start.oninput = () => {
    const d = start.value;
    start.setCustomValidity(
      blocked.some(([a, b]) => a <= d && d < b)
        ? "Choose an available day"
        : "",
    );
    end.min = d ? iso(new Date(Date.parse(d) + 86400000)) : today;
    end.max =
      blocked
        .map(([a]) => a)
        .filter((a) => a > d)
        .sort()[0] || "";
    render();
  };
  const from = params.get("start"),
    to = params.get("end");
  if (
    from >= today &&
    to > from &&
    /^\d{4}-\d{2}-\d{2}$/.test(from) &&
    /^\d{4}-\d{2}-\d{2}$/.test(to) &&
    !blocked.some(([a, b]) => from < b && to > a)
  ) {
    start.value = from;
    end.value = to;
    if (start.value && end.value) {
      month = new Date(from.slice(0, 7) + "-01T00:00:00Z");
      start.oninput();
      return;
    }
    start.value = end.value = "";
  }
  render();
}
export async function detail(user) {
  if (!/^[a-f0-9]{24}$/.test(id)) throw Error("Invalid listing link");
  const l = await api("listings/" + id),
    ride = l.kind === "ride",
    mine = user?._id === l.owner;
  main.innerHTML =
    '<div class="row gallery">' +
    l.images.map((i) => '<img alt="" src="' + esc(i.url) + '">').join("") +
    "</div><h1>" +
    esc(l.title) +
    "</h1><h2>" +
    money(l.price) +
    (ride ? " per seat" : " per day") +
    "</h2><p>" +
    esc(l.description) +
    "</p><section>" +
    esc(l.city) +
    " · " +
    esc(l.area) +
    (ride
      ? " → " +
        esc(l.destination) +
        " · " +
        esc(l.dropoff) +
        "<p>" +
        when(l.departure) +
        " — " +
        when(l.arrival) +
        " PKT</p>" +
        esc(l.vehicle) +
        " · " +
        esc(l.amenities) +
        " · " +
        l.available +
        " seats"
      : " · " +
        esc(l.condition) +
        " · " +
        esc(l.category) +
        "<p>Deposit " +
        money(l.deposit) +
        "</p>" +
        esc(l.policies) +
        "<p>Reserved dates (return day excluded)</p>" +
        (l.busy
          .map(
            (b) =>
              local(b.start).slice(0, 10) + " – " + local(b.end).slice(0, 10),
          )
          .join(", ") || "None")) +
    '</section><div class="row">' +
    (l.profile?.image
      ? '<img class="avatar" src="' + esc(l.profile.image) + '">'
      : "") +
    esc(l.profile?.name) +
    "</div>" +
    (mine
      ? '<a href="' +
        (ride ? "addride" : "add") +
        ".html?id=" +
        id +
        '">Edit listing</a>'
      : !user
        ? '<a href="login.html">Sign in to book or message</a>'
        : '<nav><button id="save">Save favorite</button><button id="chat">Message ' +
          (ride ? "driver" : "owner") +
          '</button></nav><form class="panel" id="reserve">' +
          (ride
            ? field(
                "quantity",
                "Seats",
                "number",
                1,
                'required min="1" max="' + l.available + '"',
              )
            : field(
                "start",
                "First day",
                "date",
                "",
                'required min="' + local(Date.now()).slice(0, 10) + '"',
              ) + field("end", "Return date", "date")) +
          "<button>Review price</button></form>") +
    "<h2>Reviews · " +
    (l.summary
      ? l.summary.average.toFixed(1) + " / 5 (" + l.summary.count + ")"
      : "None yet") +
    "</h2>" +
    l.reviews
      .map(
        (r) =>
          "<article>" +
          r.rating +
          " ★ " +
          esc(r.text) +
          (user
            ? '<details><summary>Report</summary><form id="r' +
              r._id +
              '">' +
              field("text", "Reason") +
              "<button>Submit report</button></form></details>"
            : "") +
          "</article>",
      )
      .join("");
  if (user)
    for (const r of l.reviews)
      submit("#r" + r._id, async (f) => {
        await api("reports", "POST", { review: r._id, ...values(f) });
        toast("Report submitted");
      });
  if ($("#reserve")) {
    if (!ride) calendar(l.busy);
    else {
      const quantity = Number(params.get("quantity"));
      if (
        Number.isInteger(quantity) &&
        quantity >= 1 &&
        quantity <= l.available
      )
        $("#reserve").elements.quantity.value = quantity;
    }
    $("#save").onclick = async () => {
      await api("favorites/" + id, "PUT");
      toast("Saved to favorites");
    };
    $("#chat").onclick = async () => {
      const c = await api("conversations", "POST", { listing: id });
      location.assign("dashboard.html?chat=" + c._id + "#messages");
    };
    let key = crypto.randomUUID();
    $("#reserve").oninput = () => (key = crypto.randomUUID());
    submit("#reserve", async (f) => {
      const data = { listing: id, ...values(f) },
        q = await api("quotes", "POST", data);
      if (
        !(await confirmAction(
          "Base " +
            money(q.base) +
            " · Fee " +
            money(q.fee) +
            " · Tax " +
            money(q.tax) +
            " · Deposit " +
            money(q.deposit) +
            " · Cash at pickup " +
            money(q.total) +
            ". " +
            (ride ? "Reserve seats?" : "Send request?"),
        ))
      )
        return;
      await api("bookings", "POST", { ...data, key, total: q.total });
      location.assign("dashboard.html#bookings");
    });
  }
  const related = await api(
    "listings?" +
      new URLSearchParams({
        kind: l.kind,
        ...(ride ? { city: l.city } : { category: l.category }),
      }),
  );
  main.insertAdjacentHTML(
    "beforeend",
    '<h2>Related listings</h2><div class="cards">' +
      related
        .filter((r) => r._id !== id)
        .slice(0, 3)
        .map(card)
        .join("") +
      "</div>",
  );
}
