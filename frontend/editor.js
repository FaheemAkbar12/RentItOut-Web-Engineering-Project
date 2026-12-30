import "./editor.css";
import { api } from "./api.js";
import { cities, categories } from "./catalog.js";
import { icon } from "./navbar.js";
import { $, main, esc, field, id, local, money, submit } from "./ui.js";

function photos(existing, ride) {
  const input = $("#photo-input"),
    drop = $("#drop-zone"),
    warning = $("#photo-error");
  const saved = existing.map((i) => ({ url: i.url, id: i._id }));
  const photos = [...saved];
  function render() {
    $("#photo-count").textContent = photos.length + " / 6";
    $("#preview").innerHTML = photos
      .map(
        (p, i) =>
          `<div class="photo-tile"><img alt="Photo ${i + 1}" src="${esc(p.url)}">${i === 0 ? "<span>Cover</span>" : ""}<button type="button" data-remove="${i}" aria-label="Remove photo ${i + 1}">${icon("close")}</button></div>`,
      )
      .join("");
    $("#undo-photo").hidden =
      !saved.some((p) => !photos.includes(p)) || photos.length >= 6;
    input.required = !ride && !photos.length;
  }
  function add(files) {
    warning.textContent = "";
    if (photos.length + files.length > 6) {
      warning.textContent = "Choose up to six photos in total.";
      return;
    }
    for (const file of files) {
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size >= 5242880 ||
        !file.size
      ) {
        warning.textContent = "Use JPEG, PNG or WebP photos under 5 MB each.";
        continue;
      }
      photos.push({ file, url: URL.createObjectURL(file) });
    }
    render();
  }
  input.onchange = () => {
    add([...input.files]);
    input.value = "";
  };
  input.oninvalid = () => {
    warning.textContent = "Add at least one photo of your item.";
  };
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add("dragging");
  };
  drop.ondragleave = () => drop.classList.remove("dragging");
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove("dragging");
    add([...e.dataTransfer.files]);
  };
  $("#preview").onclick = (e) => {
    const button = e.target.closest("[data-remove]");
    if (!button) return;
    const [p] = photos.splice(+button.dataset.remove, 1);
    if (p.file) URL.revokeObjectURL(p.url);
    warning.textContent = "";
    render();
    input.focus();
  };
  $("#undo-photo").onclick = () => {
    const restored = saved.find((p) => !photos.includes(p));
    if (!restored || photos.length >= 6) return;
    photos.splice(saved.indexOf(restored), 0, restored);
    warning.textContent = "";
    render();
  };
  render();
  return (body) => {
    body.set(
      "remove",
      saved
        .filter((p) => !photos.includes(p))
        .map((p) => p.id)
        .join(","),
    );
    for (const p of photos) if (p.file) body.append("images", p.file);
  };
}

export async function editor(ride) {
  if (id && !/^[a-f0-9]{24}$/.test(id)) throw Error("Invalid listing link");
  const listing = id ? await api("listings/" + id) : {};
  const f = (key, label, hint = "", type = "text", extra = "") =>
    field(
      key,
      label,
      type,
      type === "datetime-local" && listing[key]
        ? local(listing[key])
        : (listing[key] ?? ""),
      `required placeholder="${esc(hint)}" ${type === "text" ? 'maxlength="100"' : ""} ${extra}`,
    );
  const amount = (key, label, hint, min = 1) =>
    f(
      key,
      label,
      hint,
      "number",
      `min="${min}" max="10000000" inputmode="numeric"`,
    );
  const city = (key, label, hint) =>
    f(key, label, hint, "text", 'list="cities"');
  const panel = (symbol, title, content) =>
    `<section><h2>${icon(symbol)}${title}</h2><div class="editor-fields">${content}</div></section>`;
  const title = id
    ? ride
      ? "Edit ride"
      : "Edit item"
    : ride
      ? "Offer a ride"
      : "List an item";
  main.classList.add("editor-page");
  main.innerHTML = `<div class="editor-hero ${ride ? "ride-hero" : ""}">
 <a href="dashboard.html#mine">${icon("arrow")}My listings</a>
 <h1>${title}</h1><p>${ride ? "Share your route and split the cost of your trip." : "Help renters see what’s included and where to pick it up."}</p></div>
 <form id="edit">
 <div class="editor-details">
 ${panel(
   ride ? "pin" : "box",
   ride ? "Route & schedule" : "Item details",
   f(
     "title",
     ride ? "Ride title" : "Item title",
     ride ? "Islamabad to Lahore via M-2" : "Canon EOS R50 with lens",
   ) +
     (ride
       ? city("city", "Origin", "Islamabad") +
         city("destination", "Destination", "Lahore") +
         f("area", "Pickup", "Faizabad bus stop") +
         f("dropoff", "Drop-off", "Kalma Chowk") +
         f(
           "departure",
           "Departure (PKT)",
           "",
           "datetime-local",
           'min="' + local(Date.now() + 60000) + '"',
         ) +
         f("arrival", "Arrival (PKT)", "", "datetime-local")
       : f("category", "Category", "Photography", "text", 'list="categories"') +
         f("condition", "Condition", "Like new") +
         f(
           "description",
           "Description",
           "Include the model, accessories and any signs of wear.",
           "textarea",
         )),
 )}
 ${
   ride
     ? panel(
         "car",
         "Vehicle & passengers",
         f("vehicle", "Vehicle", "Toyota Corolla") +
           f(
             "seats",
             "Available seats",
             "3",
             "number",
             'min="1" max="60" inputmode="numeric"',
           ) +
           f(
             "amenities",
             "Amenities",
             "AC, charging ports, luggage space",
             "textarea",
           ) +
           f(
             "description",
             "Trip details",
             "Describe stops, luggage limits and pickup instructions.",
             "textarea",
           ),
       )
     : panel(
         "pin",
         "Pickup location",
         city("city", "City", "Karachi") + f("area", "Area", "Gulshan-e-Iqbal"),
       )
 }
 ${panel("wallet", ride ? "Seat price" : "Pricing & policies", amount("price", ride ? "PKR per seat" : "PKR per day", ride ? "1200" : "2500") + (ride ? "" : amount("deposit", "Deposit (PKR)", "0", 0) + f("policies", "Rental policies", "Explain return times, handling and damage policies.", "textarea")))}
 </div>
 <div class="editor-side">
 <section><h2>${icon("photo")}${ride ? "Vehicle photos" : "Item photos"}<span id="photo-count"></span></h2>
 <p>${ride ? "Optional. Show passengers the vehicle and seating." : "Add at least one photo. The first is your cover."}</p>
 <label id="drop-zone">${icon("upload")}<strong>Choose photos</strong><span>or drop them here</span><input id="photo-input" name="images" type="file" multiple accept="image/jpeg,image/png,image/webp"></label>
 <p class="photo-help">JPEG, PNG or WebP · Under 5 MB each</p>
 <div id="photo-error" role="alert"></div><div id="preview"></div>
 <button type="button" id="undo-photo" hidden>Restore saved photo</button></section>
 <section class="editor-summary"><h2>Listing preview</h2><strong id="summary-title"></strong><p id="summary-location"></p><b id="summary-price"></b>
 <button type="submit">${id ? "Save changes" : ride ? "Publish ride" : "Publish item"}</button><progress hidden aria-label="Saving listing"></progress></section>
 </div></form>${cities}${ride ? "" : await categories()}`;
  const form = $("#edit"),
    fields = form.elements;
  const appendPhotos = photos(listing.images || [], ride);
  function update() {
    const value = (key) => fields[key].value.trim();
    $("#summary-title").textContent =
      value("title") || (ride ? "Your ride" : "Your item");
    $("#summary-location").textContent = ride
      ? (value("city") || "Origin") +
        " → " +
        (value("destination") || "Destination")
      : [value("area"), value("city")].filter(Boolean).join(", ") ||
        "Pickup location";
    $("#summary-price").textContent =
      (value("price") ? money(value("price")) : "PKR —") +
      (ride ? " / seat" : " / day");
    if (ride) {
      fields.arrival.min = value("departure");
      fields.arrival.setCustomValidity(
        value("arrival") && value("arrival") <= value("departure")
          ? "Arrival must be after departure."
          : "",
      );
    }
  }
  form.oninput = update;
  update();
  submit("#edit", async (form) => {
    const body = new FormData(form);
    body.delete("images");
    appendPhotos(body);
    body.set("kind", ride ? "ride" : "item");
    $("progress").hidden = false;
    try {
      await api(id ? "listings/" + id : "listings", id ? "PUT" : "POST", body);
      location.assign("dashboard.html#mine");
    } finally {
      $("progress").hidden = true;
    }
  });
}
