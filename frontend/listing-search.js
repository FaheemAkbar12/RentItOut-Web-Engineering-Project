import { api } from "./api.js";
import { $, main, esc, values, pager } from "./ui.js";
import { icon } from "./navbar.js";
export function listingSearch({
  kind,
  labels,
  advanced,
  heading,
  noun,
  card,
  empty,
  onFilter = () => {},
}) {
  const form = $("#filters"),
    fields = form.elements,
    out = $("#results"),
    more = $("#more-filters"),
    toggle = $("#filter-toggle");
  const query = new URLSearchParams(location.search);
  for (const key of [...Object.keys(labels), "sort"])
    if (query.has(key)) fields.namedItem(key).value = query.get(key);
  const expand = (open) => {
    more.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  };
  expand(advanced.some((k) => fields.namedItem(k).value));
  toggle.onclick = () => expand(more.hidden);
  let controller, timer;
  function update(page = 1, delay = 0) {
    clearTimeout(timer);
    controller?.abort();
    const data = values(form);
    const filters = Object.keys(labels).filter((k) => data[k]);
    const count = advanced.filter((k) => data[k]).length;
    toggle.querySelector("span").textContent = count || "";
    onFilter(data);
    $("#rental-chips").innerHTML = filters.length
      ? filters
          .map(
            (k) =>
              `<button data-clear="${k}" aria-label="Remove ${labels[k]} filter">${labels[k]} · ${esc(data[k])}${icon("close")}</button>`,
          )
          .join("") + '<button data-clear="all">Clear all</button>'
      : "";
    let warning = "";
    if (
      kind === "ride" &&
      data.quantity &&
      (!Number.isInteger(+data.quantity) ||
        +data.quantity < 1 ||
        +data.quantity > 60)
    )
      warning = "Choose between 1 and 60 seats.";
    else if (data.start && data.end && data.end <= data.start)
      warning = "Return date must be after the first day.";
    else if (kind === "item" && Boolean(data.start) !== Boolean(data.end))
      warning = "Select both dates to check availability.";
    else if (data.min && data.max && +data.min > +data.max)
      warning = "Maximum price must be at least the minimum price.";
    else if (!form.checkValidity())
      warning =
        "Check that dates are current and prices are positive whole numbers or zero.";
    $("#rental-warning").textContent = warning;
    if (warning) {
      expand(true);
      out.innerHTML = "";
      $("#rental-heading").textContent = heading;
      return;
    }
    const params = new URLSearchParams(
      Object.entries(data).filter(([, v]) => v),
    );
    if (page > 1) params.set("page", page);
    history.replaceState(
      null,
      "",
      location.pathname + (params.size ? "?" + params : ""),
    );
    controller = new AbortController();
    const { signal } = controller;
    timer = setTimeout(async () => {
      out.innerHTML = `<div class="skeleton">Finding ${noun}s…</div>`;
      try {
        const response = await api(
          "listings?kind=" + kind + "&includeTotal=1&" + params,
          "GET",
          null,
          signal,
        );
        if (signal.aborted) return;
        const { rows, total } = Array.isArray(response)
          ? { rows: response, total: null }
          : response;
        if (!rows.length && page > 1) {
          update(1);
          return;
        }
        $("#rental-heading").textContent =
          total == null
            ? heading
            : total + " " + noun + (total === 1 ? "" : "s");
        $("#matches").innerHTML = rows
          .slice(0, 6)
          .map((item) => `<option value="${esc(item.title)}"></option>`)
          .join("");
        if (!rows.length) {
          out.innerHTML = empty(filters);
          return;
        }
        const next = total == null ? rows.length === 12 : page * 12 < total;
        out.innerHTML =
          '<div class="rental-grid">' +
          rows.map((item) => card(item, data)).join("") +
          "</div>" +
          (next || page > 1 ? pager(page, next) : "");
      } catch {
        if (!signal.aborted)
          out.innerHTML =
            '<div class="rental-empty"><h3>Couldn’t load ' +
            noun +
            's</h3><button data-page-to="' +
            page +
            '">Try again</button></div>';
      }
    }, delay);
  }
  form.oninput = () => update(1, 320);
  form.onsubmit = (e) => {
    e.preventDefault();
    update();
  };
  fields.namedItem("sort").onchange = () => update();
  main.addEventListener("click", (event) => {
    const button = event.target.closest(
      "button[data-clear],button[data-page-to]",
    );
    if (!button) return;
    const { clear, pageTo } = button.dataset;
    if (clear === "all") form.reset();
    else if (clear) {
      fields.namedItem(clear).value = "";
      if (kind === "item" && (clear === "start" || clear === "end"))
        fields.namedItem("start").value = fields.namedItem("end").value = "";
    }
    update(Number(pageTo) || 1);
    if (pageTo) $("#rental-heading").scrollIntoView({ block: "start" });
  });
  const page = Number(query.get("page"));
  update(Number.isInteger(page) && page > 0 && page <= 10000 ? page : 1);
  return update;
}
