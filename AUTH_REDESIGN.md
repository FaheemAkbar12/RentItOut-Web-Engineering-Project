# RentItOut authentication redesign — review candidate

This is the proposed branded authentication interface. It is **not ready to merge against the older GitHub main branch** without reconciling it with the current Vite + Clerk codebase. The GitHub version inspected has legacy localStorage sign-in, malformed legacy shared auth/API scripts, and no Vite configuration. No working backend files, environment file, existing credentials, or marketplace pages are modified by this proposal.

## Preview
From the repository root run your existing Vite development server (if using the current Vite codebase), or a simple static server for a visual-only review:

    python -m http.server 8000

Open http://localhost:8000/Login.html. Click Sign Up and Sign In, toggle the theme, use password visibility, and exercise the forgot-password UI. The forms deliberately fail closed when Clerk is not configured. No demo authentication or fake account is created.

## Source
- Login.html / signup.html: equivalent accessible entry points and multi-step views.
- css/auth-page.css: responsive theme, tokens, card and 740ms switching animation.
- js/auth-page.js: UI state, validation, email and Google flows, recovery, loading, session activation.
- js/clerk-auth.js: reusable SDK/real bearer-token profile sync and logout adapter.
- js/auth-icons.js: local vector interface icons.
- assets/auth-login.webp, assets/auth-signup.webp: generated editorial images, optimized for web.
- tests/auth-adapter.test.mjs: isolated tests against the SDK boundary.

## Connect to the current application
Reuse the existing Clerk instance via window.rentItOutClerk. If that is not available, the adapter uses the existing Vite public publishable key (VITE_CLERK_PUBLISHABLE_KEY) and loads Clerk's version 5 browser SDK, compatible with the Core 2 custom-flow methods. The public configuration object window.RENTITOUT_CONFIG can also supply an already-existing public key and route overrides. Do not add any secret keys to client files. The current project's credentials should stay exactly where they are.

- VITE_API_URL: existing Express base URL; the inspected repo uses /api/v1/users/profile.
- VITE_USER_PROFILE_URL: optional override for the exact profile endpoint if the current project differs.
- VITE_TERMS_URL and VITE_PRIVACY_URL: existing valid legal-page URLs. Signup blocks until both are configured and the user consents; do not invent legal policies.
- VITE_CLERK_COLLECT_NAME=false when first/last name collection is disabled in Clerk.
- window.RENTITOUT_CONFIG.dashboardUrl: optional same-origin dashboard path; default userddash.html, matching the inspected repo.
- window.RENTITOUT_CONFIG.syncUser: optional existing async profile sync function accepting the Clerk instance, if the newer project already has one.

Clerk must have email/password, email verification codes, and Google OAuth enabled. The redirect/callback is Login.html?oauth_callback=1, followed by Login.html?auth_complete=1 and genuine session/profile checks. The app's approved URLs must include the existing origin. The existing dashboard and logout handlers in the current app should use the shared real Clerk session and signOut(), not localStorage flags. No passwords or tokens are persisted by this code, and it does not create an additional database.

Before production release:
1. Port this candidate onto the actual latest Vite/Clerk source.
2. Confirm the SDK version and configured signup fields, legal policies, and route names.
3. Confirm the backend verifies the JWT and performs a secure unique Clerk-ID profile upsert.
4. Test Google login/signup and callback, existing and duplicate emails, email OTP, invalid credentials, password reset and email delivery, dashboard, profile sync, logout, session renewal, network loss, keyboard access, mobile/tablet, dark mode, reduced motion.
5. Do not merge until end-to-end checks pass.

## Verification completed in this workspace
Run: node --test tests/auth-adapter.test.mjs
The six adapter tests pass with SDK-boundary stubs. HTML structure and JS syntax pass.
Live Clerk, MongoDB, and a full visual browser smoke test are not validated here: the current project credentials/configuration are unavailable and the command environment lacks a working Chromium binary. The preview does not bypass security to compensate.
