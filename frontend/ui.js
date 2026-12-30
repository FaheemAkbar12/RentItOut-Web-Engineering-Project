export const $ = (selector) => document.querySelector(selector),
  main = $("main");
export const params = new URLSearchParams(location.search),
  id = params.get("id");
export const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export const money = (v) =>
  new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 0,
  }).format(v);
export const when = (v) =>
  new Date(v).toLocaleString("en-PK", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  });
export const local = (v) =>
  new Date(+new Date(v) + 18000000).toISOString().slice(0, 16);
export const values = (f) => Object.fromEntries(new FormData(f));
let timer;
export function toast(message) {
  const out = $("output");
  out.textContent = message;
  out.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (out.hidden = true), 5000);
}
export function confirmAction(message) {
  const dialog = $("dialog");
  $("dialog p").textContent = message;
  dialog.returnValue = "no";
  dialog.showModal();
  return new Promise(
    (done) => (dialog.onclose = () => done(dialog.returnValue === "yes")),
  );
}
export function submit(selector, fn) {
  const form = $(selector);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector(
      'button[type="submit"], button:not([type])',
    );
    if (button.disabled) return;
    button.disabled = true;
    const label = button.textContent;
    button.textContent = "Working…";
    try {
      await fn(form);
    } catch (err) {
      toast(err.message);
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  };
}
export function field(
  name,
  label,
  type = "text",
  value = "",
  extra = "required",
) {
  return (
    '<label class="' +
    (type === "textarea" ? "wide" : "") +
    '">' +
    label +
    (type === "textarea"
      ? '<textarea maxlength="2000" name="' +
        name +
        '" ' +
        extra +
        ">" +
        esc(value) +
        "</textarea>"
      : '<input type="' +
        type +
        '" name="' +
        name +
        '" value="' +
        esc(value) +
        '" ' +
        extra +
        ">") +
    "</label>"
  );
}
export function card(l) {
  const ride = l.kind === "ride";
  return (
    '<article><a href="' +
    (ride ? "traveldetail" : "itemdetail") +
    ".html?id=" +
    l._id +
    '">' +
    (l.images[0]
      ? '<img class="cover" loading="lazy" alt="" src="' +
        esc(l.images[0].url) +
        '">'
      : "") +
    "<h3>" +
    esc(l.title) +
    "</h3></a><p>" +
    esc(l.city) +
    (ride
      ? " → " +
        esc(l.destination) +
        "<br>" +
        when(l.departure) +
        " · " +
        l.available +
        " seats"
      : " · " + esc(l.category)) +
    "</p><strong>" +
    money(l.price) +
    (ride ? " / seat" : " / day") +
    "</strong></article>"
  );
}
export function pager(page, more) {
  return (
    "<nav>" +
    (page > 1
      ? '<button data-page-to="' + (page - 1) + '">Previous</button>'
      : "") +
    " Page " +
    page +
    (more ? '<button data-page-to="' + (page + 1) + '">Next</button>' : "") +
    "</nav>"
  );
}
