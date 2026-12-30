import { auth } from "./api.js";
import { signupForm, loginForm } from "./signup.js";
import lake from "./lake.webp";
import trek from "./trek.webp";

const body = document.body;
const dark = document.documentElement.classList;
dark.toggle("dark", localStorage.theme !== "light");
const icon = (path) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const icons = [
  icon("M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5"),
  icon("M3 17v-5l3-7h12l3 7v5H3z M3 12h18 M6 15h1m10 0h1 M5 17v3m14-3v3"),
  icon(
    "M3 19v-2a6 6 0 0 1 12 0v2 M12.5 6.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M16 3a3.5 3.5 0 0 1 0 7m2 2q4 1 4 7",
  ),
];
function story(mode, title, accent, summary, tags) {
  return `<div class="story ${mode}"><h2>${title}<br><span>${accent}</span></h2><p>${summary}</p><div class="tags">${tags.map((t, i) => `<span>${icons[i]}${t}</span>`).join("")}</div></div>`;
}
document.querySelector("main").innerHTML = `
<div class="visual">
<img class="login" src="${lake}" alt="">
<img class="signup" src="${trek}" alt="">
<a class="brand" href="/" aria-label="RentItOut home">${icon("M2 19L10 4l5 9 3-5 5 11H2z M7 10l3 2 2-3")}<b>Rent<span>It</span>Out</b></a>
${story("login", "Rent Anything.", "Go Anywhere.", "Find the gear you need, share a ride, and meet your next travel buddy.", ["Rent items", "Share rides", "Travel buddies"])}
${story("signup", "Own Less.", "Experience More.", "Earn from what you own and find great company for your next adventure.", ["List & earn", "Offer a ride", "Explore together"])}
</div>
<div class="panel">
<button id="theme" aria-label="Toggle dark mode">${icon("M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10Z")}</button>
<div id="clerk"><p role="status">Loading secure sign-in…</p></div>
</div>`;
const root = document.querySelector("#clerk");
const theme = document.querySelector("#theme");
theme.setAttribute("aria-pressed", String(dark.contains("dark")));
theme.onclick = () => {
  localStorage.theme = dark.toggle("dark") ? "dark" : "light";
  theme.setAttribute("aria-pressed", String(dark.contains("dark")));
};
function showError() {
  root.innerHTML =
    '<p role="alert">Unable to load secure sign-in. Check your connection and try again.</p><a href="">Try again</a>';
}
const opts = {
  routing: "hash",
  signUpUrl: "/signup.html",
  signInUrl: "/login.html",
  fallbackRedirectUrl: "/dashboard.html",
  appearance: {
    options: { socialButtonsPlacement: "bottom" },
    variables: {
      colorPrimary: "var(--accent)",
      colorForeground: "var(--ink)",
      colorBackground: "var(--paper)",
      colorInput: "var(--paper)",
      colorInputForeground: "var(--ink)",
      colorMutedForeground: "var(--muted)",
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      borderRadius: "12px",
    },
    elements: {
      rootBox: "auth-root",
      cardBox: "auth-box",
      card: "auth-card",
      headerTitle: "auth-heading",
      headerSubtitle: "auth-sub",
      formButtonPrimary: "auth-submit",
      socialButtonsBlockButton: "auth-google",
      formFieldInput: "auth-input",
      footer: "auth-footer",
      footerActionLink: "auth-switch",
    },
  },
};
function mount(mode) {
  body.dataset.page = mode;
  const signup = mode === "signup";
  document.title = (signup ? "Sign up" : "Sign in") + " · RentItOut";
  document
    .querySelectorAll(".story")
    .forEach((el) => (el.hidden = !el.classList.contains(mode)));
  // Each Clerk tree owns its children until its asynchronous unmount finishes.
  const host = document.createElement("div");
  root.replaceChildren(host);
  // Keep Clerk's hosted steps for callbacks and invitation transfers.
  const query = new URLSearchParams(location.search);
  if (
    (!location.hash || location.hash === "#/") &&
    !query.has("__clerk_ticket") &&
    !query.has("__clerk_status")
  )
    (signup ? signupForm : loginForm)(host, window.Clerk, opts);
  else if (signup) window.Clerk.mountSignUp(host, opts);
  else window.Clerk.mountSignIn(host, opts);
}
let switchTimer;
function change(mode, push) {
  if (mode === body.dataset.page) return;
  // Animate explicit switches only, never a change in device orientation.
  body.classList.add("switching");
  clearTimeout(switchTimer);
  switchTimer = setTimeout(() => body.classList.remove("switching"), 800);
  if (!root.querySelector(".registration")) {
    if (body.dataset.page === "signup")
      window.Clerk.unmountSignUp(root.firstElementChild);
    else window.Clerk.unmountSignIn(root.firstElementChild);
  }
  if (push) history.pushState(null, "", "/" + mode + ".html");
  mount(mode);
}
async function start() {
  await auth({
    signIn: {
      start: {
        title: "Welcome back!",
        titleCombined: "Welcome back!",
        subtitle: "Sign in to continue your RentItOut journey.",
        subtitleCombined: "Sign in to continue your RentItOut journey.",
      },
    },
    signUp: {
      start: {
        title: "Create your account",
        subtitle: "Join RentItOut to rent, share and explore together.",
      },
    },
  });
  if (!window.Clerk) return showError();
  if (window.Clerk.session) return location.replace("/dashboard.html");
  mount(body.dataset.page);
  // Leave OAuth callbacks, recovery and verification navigation to Clerk.
  root.addEventListener(
    "click",
    (e) => {
      const link = e.target.closest("a.auth-switch");
      if (!link || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)
        return;
      const url = new URL(link.href);
      const next = body.dataset.page === "login" ? "signup" : "login";
      if (
        url.origin !== location.origin ||
        url.pathname !== "/" + next + ".html" ||
        url.hash ||
        url.search
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      change(next, true);
    },
    true,
  );
  window.addEventListener("popstate", () =>
    change(location.pathname === "/signup.html" ? "signup" : "login", false),
  );
}
start().catch(showError);
