import "./home.css";
import { api } from "./api.js";
import { main, $, esc, money, when } from "./ui.js";
import { icon } from "./navbar.js";
import { cities } from "./catalog.js";
import { topics as categories } from "./topics.js";
import trek from "./trek.webp";
function rental(row) {
  return `<a class="item-preview" href="itemdetail.html?id=${encodeURIComponent(row._id)}">
 ${row.images?.[0]?.url ? `<img loading="lazy" alt="" src="${esc(row.images[0].url)}">` : `<div class="no-photo">${icon("box")}</div>`}
 <div><small>${esc(row.category)}</small><h3>${esc(row.title)}</h3>
 <span>${icon("pin")}${esc(row.city)}</span><strong>${money(row.price)} <small>/ day</small></strong></div></a>`;
}
function ride(row) {
  return `<a class="ride-preview" href="traveldetail.html?id=${encodeURIComponent(row._id)}">
 <small>${icon("calendar")}${when(row.departure)}</small>
 <h3>${esc(row.city)} ${icon("arrow")} ${esc(row.destination)}</h3>
 <p>${esc(row.title)}</p>
 <div><span>${icon("user")}${esc(row.available)} ${row.available === 1 ? "seat" : "seats"}</span><strong>${money(row.price)} <small>/ seat</small></strong></div></a>`;
}
async function feed(kind) {
  const out = $("#" + kind + "-feed"),
    travel = kind === "ride";
  out.innerHTML = '<div class="skeleton">Loading…</div>';
  try {
    const rows = await api("listings?kind=" + kind);
    if (!rows.length) {
      out.innerHTML = `<div class="home-note"><span>${travel ? "No rides found." : "No rental items available yet."}</span><a href="${travel ? "addride" : "add"}.html">${travel ? "Share your route" : "List your first item"} ${icon("arrow")}</a></div>`;
      return;
    }
    out.innerHTML = `<h3 class="feed-title">${travel ? "Upcoming rides" : "Recently listed"}</h3><div class="home-grid">${rows
      .slice(0, travel ? 3 : 4)
      .map(travel ? ride : rental)
      .join("")}</div>`;
  } catch {
    out.innerHTML = `<div class="home-note">Couldn’t load ${travel ? "rides" : "rentals"}. <button>Try again</button></div>`;
    out.querySelector("button").onclick = () => feed(kind);
  }
}
export function homepage() {
  main.classList.add("market-home");
  main.innerHTML = `
 <div class="home-hero">
 <h1>Rent anything.<br><span>Go anywhere.</span></h1>
 <p>Rent gear from people nearby or find a travel buddy for your next trip across Pakistan.</p>
 </div>
 <div class="finder">
 <div class="finder-modes" role="group" aria-label="Search type">
 <button type="button" aria-pressed="true" aria-controls="item-search">${icon("box")}Rent items</button>
 <button type="button" aria-pressed="false" aria-controls="ride-search">${icon("car")}Travel Buddy</button></div>
 <form action="itemlisting.html" id="item-search" role="search" aria-label="Rental search">
 <label>${icon("search")}<span>What do you need?<input type="search" name="q" placeholder="Camera, tent, drill…" maxlength="100"></span></label>
 <label>${icon("pin")}<span>Location<input name="city" list="cities" placeholder="Any city"></span></label>
 <button>${icon("search")}Search rentals</button></form>
 <form action="travel.html" id="ride-search" role="search" aria-label="Ride search" hidden>
 <label>${icon("pin")}<span>From<input name="city" list="cities" placeholder="Leaving from"></span></label>
 <label>${icon("pin")}<span>To<input name="destination" list="cities" placeholder="Going to"></span></label>
 <label>${icon("calendar")}<span>Departure<input name="start" type="date"></span></label>
 <button>${icon("search")}Find a ride</button></form>
 ${cities}</div>
 <section aria-labelledby="rent-heading">
 <div class="section-head"><h2 id="rent-heading">Explore rentals</h2><a href="itemlisting.html">All rentals ${icon("arrow")}</a></div>
 <div class="home-grid topics">${categories.map(([label, q, img]) => `<a href="itemlisting.html?q=${q}"><img alt="" src="${img}"><span>${label}${icon("arrow")}</span></a>`).join("")}</div>
 <div id="item-feed" aria-live="polite"></div>
 </section>
 <section aria-labelledby="buddy-heading">
 <div class="section-head"><h2 id="buddy-heading">Travel Buddy</h2><a href="travel.html">All rides ${icon("arrow")}</a></div>
 <div class="buddy-banner"><img alt="" loading="lazy" src="${trek}">
 <div><h3>Share the ride. Split the cost.</h3>
 <p>Find a seat with someone heading your way, or offer your spare seats to fellow travelers.</p>
 <div class="buddy-actions"><a class="cta" href="travel.html">Find a ride ${icon("arrow")}</a><a href="addride.html">Offer a ride</a></div></div></div>
 <div id="ride-feed" aria-live="polite"></div>
 </section>`;
  const buttons = main.querySelectorAll(".finder-modes button");
  for (const button of buttons)
    button.onclick = () => {
      for (const option of buttons) {
        option.setAttribute("aria-pressed", String(option === button));
        document.getElementById(option.getAttribute("aria-controls")).hidden =
          option !== button;
      }
    };
  feed("item");
  feed("ride");
}
