import "./rentals.css";
import "./travel.css";
import { $, main, esc, local, money } from "./ui.js";
import { icon } from "./navbar.js";
import { cities } from "./catalog.js";
import { listingSearch } from "./listing-search.js";

const routes = [
  ["Islamabad", "Lahore"],
  ["Karachi", "Hyderabad"],
  ["Lahore", "Multan"],
  ["Peshawar", "Islamabad"],
];
const timeZone = "Asia/Karachi";
const date = new Intl.DateTimeFormat("en-GB", {
  timeZone,
  weekday: "short",
  day: "numeric",
  month: "short",
});
const clock = new Intl.DateTimeFormat("en-US", {
  timeZone,
  hour: "numeric",
  minute: "2-digit",
});
function rideCard(ride, filters) {
  const start = new Date(ride.departure),
    end = new Date(ride.arrival);
  const duration = Math.round((end - start) / 60000);
  const overnight = local(end).slice(0, 10) !== local(start).slice(0, 10);
  const params = new URLSearchParams({ id: ride._id });
  if (filters.quantity) params.set("quantity", filters.quantity);
  const stop = (time, city, area) => `<div class="ride-stop">
 <strong>${clock.format(time)}</strong>
 <b>${esc(city)}</b><small>${esc(area)}</small></div>`;
  return `<article class="ride-ticket">
 <div class="trip">
 <div class="trip-info"><span>${icon("calendar")}${date.format(start)}${overnight ? " – " + date.format(end) : ""}</span>
 <span class="seat-count">${icon("user")}${esc(ride.available)} ${ride.available === 1 ? "seat" : "seats"} left</span></div>
 <div class="journey">
 ${stop(start, ride.city, ride.area)}
 <div class="journey-line"><span>${duration >= 60 ? Math.floor(duration / 60) + "h " : ""}${duration % 60 ? (duration % 60) + "m" : ""}</span><div>${icon("car")}</div></div>
 ${stop(end, ride.destination, ride.dropoff)}
 </div>
 <div class="trip-foot"><h3><a href="traveldetail.html?${esc(params)}">${esc(ride.title)}</a></h3>
 <p>${esc(ride.vehicle)}${ride.amenities ? " · " + esc(ride.amenities) : ""}</p></div>
 </div>
 <div class="ticket-price"><span><strong>${money(ride.price)}</strong> per seat</span>
 ${Number(filters.quantity) > 1 ? `<small>${money(ride.price * Number(filters.quantity))} for ${Number(filters.quantity)} seats before fees</small>` : ""}
 <span class="ride-cta">View ride ${icon("arrow")}</span></div></article>`;
}
export function travel() {
  main.classList.add("rentals-page", "travel-page");
  main.innerHTML = `
 <div class="rental-intro">
 <h1>Travel <span>Buddy</span></h1>
 <p>Find a seat, share the cost and travel together across Pakistan.</p>
 <a href="addride.html">${icon("plus")}Offer a ride</a></div>
 <form id="filters" role="search" aria-label="Find a ride">
 <div class="route-search">
 <label class="from-city">From<input name="city" list="cities" maxlength="100" placeholder="Leaving from"></label>
 <button type="button" id="swap" aria-label="Swap origin and destination" title="Swap cities">${icon("swap")}</button>
 <label class="to-city">To<input name="destination" list="cities" maxlength="100" placeholder="Going to"></label>
 <label class="ride-date">Departure<input type="date" name="start" min="${local(Date.now()).slice(0, 10)}"></label>
 <label class="ride-seats">Seats<input name="quantity" type="number" min="1" max="60" inputmode="numeric" placeholder="1"></label>
 <button type="button" id="filter-toggle" aria-expanded="false" aria-controls="more-filters">${icon("sliders")}Filters<span></span></button>
 <button class="rental-submit">${icon("search")}Find a ride</button>
 </div>
 <div id="more-filters" hidden>
 <label>Keywords<input type="search" name="q" list="matches" placeholder="Pickup, vehicle or amenities" maxlength="100"></label>
 <label>Min PKR / seat<input type="number" name="min" min="0" inputmode="numeric" placeholder="0"></label>
 <label>Max PKR / seat<input type="number" name="max" min="0" inputmode="numeric" placeholder="Any"></label>
 </div>
 <div role="alert" id="rental-warning"></div>
 </form>${cities}<datalist id="matches"></datalist>
 <div class="route-shortcuts" role="group" aria-label="Route shortcuts">
 ${routes.map(([from, to], i) => `<button data-route="${i}">${from} ${icon("arrow")} ${to}</button>`).join("")}</div>
 <div id="rental-chips"></div>
 <div class="rental-toolbar"><h2 id="rental-heading">Upcoming rides</h2>
 <select name="sort" form="filters" aria-label="Sort rides">
 <option value="soon">Earliest departure</option><option value="new">Newest first</option>
 <option value="low">Lowest fare</option><option value="high">Highest fare</option></select></div>
 <div id="results" aria-live="polite"></div>`;
  const form = $("#filters"),
    fields = form.elements;
  const update = listingSearch({
    kind: "ride",
    noun: "ride",
    heading: "Upcoming rides",
    advanced: ["q", "min", "max"],
    labels: {
      city: "From",
      destination: "To",
      start: "Departure",
      quantity: "Seats",
      q: "Search",
      min: "Min PKR",
      max: "Max PKR",
    },
    card: rideCard,
    onFilter(data) {
      for (const b of main.querySelectorAll("[data-route]")) {
        const [from, to] = routes[b.dataset.route];
        b.setAttribute(
          "aria-pressed",
          String(data.city === from && data.destination === to),
        );
      }
    },
    empty(filters) {
      return `<div class="rental-empty">${icon("car")}<h3>No rides found.</h3>
 ${filters.length ? '<p>Try a different date, route or number of seats.</p><button data-clear="all">Clear filters</button>' : '<p>Driving somewhere soon? Share your route and fill your spare seats.</p><a class="cta" href="addride.html">Share your route</a>'}</div>`;
    },
  });
  function route(from, to) {
    fields.city.value = from;
    fields.destination.value = to;
    update();
  }
  $("#swap").onclick = () => route(fields.destination.value, fields.city.value);
  $(".route-shortcuts").onclick = (e) => {
    const button = e.target.closest("[data-route]");
    if (button) route(...routes[button.dataset.route]);
  };
}
