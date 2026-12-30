import "./rentals.css";
import { listingSearch } from "./listing-search.js";
import { $, main, esc, money, local } from "./ui.js";
import { icon } from "./navbar.js";
import { cities, categories } from "./catalog.js";
import { topics } from "./topics.js";

const labels = {
  q: "Search",
  city: "City",
  category: "Category",
  min: "Min PKR",
  max: "Max PKR",
  start: "From",
  end: "Return",
};
const advanced = ["category", "min", "max", "start", "end"];

function rentalCard(item, dates) {
  const params = new URLSearchParams({ id: item._id, ...dates });
  const image = item.images?.[0]?.url;
  const location = [item.area, item.city].filter(Boolean).join(", ");
  return `<article class="rental-card">
 <div class="rental-media">
 ${icon("box")}${image ? `<img src="${esc(image)}" alt="" loading="lazy">` : ""}
 ${item.category ? `<span>${esc(item.category)}</span>` : ""}
 </div>
 <div class="rental-copy">
 <h3><a href="itemdetail.html?${esc(params)}">${esc(item.title)}</a></h3>
 <p>${icon("pin")}${esc(location)}</p>
 <div class="rental-facts">
 ${item.condition ? `<span>${esc(item.condition)}</span>` : ""}
 ${item.deposit != null ? `<span>${item.deposit ? money(item.deposit) + " deposit" : "No deposit"}</span>` : ""}
 </div>
 <div class="daily"><strong>${money(item.price)} <small>/ day</small></strong>${icon("arrow")}</div>
 </div></article>`;
}

export function rentals() {
  main.classList.add("rentals-page");
  main.innerHTML = `
 <div class="rental-intro">
 <h1>Explore <span>rentals</span></h1>
 <p>Find gear for your next trip, project or day out.</p>
 <a href="add.html">${icon("plus")} List an item</a>
 </div>
 <form id="filters" role="search" aria-label="Rental search">
 <div class="rental-search">
 <label>${icon("search")}<input aria-label="Search rentals" name="q" type="search" list="matches" maxlength="100" placeholder="What do you need?"></label>
 <label>${icon("pin")}<input aria-label="City" name="city" list="cities" maxlength="100" placeholder="Any city"></label>
 <button id="filter-toggle" type="button" aria-controls="more-filters" aria-expanded="false">${icon("sliders")} Filters <span></span></button>
 <button class="rental-submit">Search ${icon("arrow")}</button>
 </div>
 <div id="more-filters" hidden>
 <label>Category<input name="category" list="categories" maxlength="100" placeholder="Any category"></label>
 <label>Min PKR / day<input name="min" type="number" min="0" inputmode="numeric" placeholder="0"></label>
 <label>Max PKR / day<input name="max" type="number" min="0" inputmode="numeric" placeholder="Any"></label>
 <label>First day<input name="start" type="date" min="${local(Date.now()).slice(0, 10)}"></label>
 <label>Return date<input name="end" type="date" min="${local(Date.now()).slice(0, 10)}"></label>
 </div>
 <div id="rental-warning" role="alert"></div>
 </form>
 ${cities}<datalist id="matches"></datalist>
 <div class="quick-rent" role="group" aria-label="Quick searches">
 <button data-term="">${icon("grid")}All items</button>
 ${topics.map(([label, term, img]) => `<button data-term="${term}"><img alt="" src="${img}">${label}</button>`).join("")}
 </div>
 <div id="rental-chips"></div>
 <div class="rental-toolbar"><h2 id="rental-heading">Rental items</h2>
 <select name="sort" form="filters" aria-label="Sort rentals"><option value="">Newest first</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select></div>
 <div id="results" aria-live="polite"></div>`;
  categories()
    .then((html) => main.insertAdjacentHTML("beforeend", html))
    .catch(() => {
      /* Category remains a free-text field. */
    });
  $("#results").addEventListener(
    "error",
    (e) => {
      if (e.target.matches(".rental-media img")) e.target.remove();
    },
    true,
  );

  const update = listingSearch({
    kind: "item",
    labels,
    advanced,
    noun: "rental",
    heading: "Rental items",
    onFilter(data) {
      for (const b of main.querySelectorAll("[data-term]"))
        b.setAttribute(
          "aria-pressed",
          String(b.dataset.term === data.q.toLowerCase()),
        );
    },
    empty(filters) {
      return `<div class="rental-empty">${icon(filters.length ? "search" : "box")}<h3>${filters.length ? "No matching rentals" : "No rental items available yet."}</h3>
 ${filters.length ? '<p>Try a different city, price range or rental period.</p><button data-clear="all">Clear filters</button>' : '<p>Have something others could use? Set a daily rate and list it here.</p><a class="cta" href="add.html">List your first item</a>'}</div>`;
    },
    card(item, data) {
      return rentalCard(
        item,
        data.start && data.end ? { start: data.start, end: data.end } : {},
      );
    },
  });
  $(".quick-rent").onclick = (e) => {
    const button = e.target.closest("[data-term]");
    if (!button) return;
    $("#filters").elements.namedItem("q").value = button.dataset.term;
    update();
  };
}
