# API guide

Paths are relative to VITE_API_URL. Responses are JSON documents, arrays or an error string under error. Use Authorization Bearer with a Clerk session JWT on protected calls. List pages start at page=1 with 12 rows unless noted. Invalid input returns 400, missing session 401, forbidden 403, missing resources 404 and conflicts 409.

## Public

- GET /health returns readiness or 503. GET /categories lists visible suggestions.
- GET /listings requires kind=item or ride. Optional q, category, city, destination, min, max, start, end, quantity, sort=low or high and page. Dates are YYYY-MM-DD. GET /listings/:id includes owner profile, reserved intervals and recent reviews.

## Signed in

- GET /me, /stats, /unread and /mine. PATCH /profile accepts phone. Edit identity in Clerk. GET /bookings accepts optional kind, status and side (incoming or outgoing).
- POST /listings or PUT /listings/:id with multipart images (six JPEG, PNG or WebP files up to 5 MiB each), optional comma-separated remove image IDs and kind, title, description, city, area, price. Items add condition, category, deposit, policies. Rides add destination, dropoff, departure, arrival (local ISO date and time), vehicle, amenities, seats. DELETE /listings/:id archives.
- POST /quotes takes listing plus start and end or quantity. POST /bookings adds total from quote and a UUID key per submission. GET /bookings or /bookings/:id. PATCH /bookings/:id accepts status. See [transitions](DATABASE.md).
- GET /payments. PATCH /payments/:id accepts action received, return or refund for cash.
- GET /favorites, PUT or DELETE /favorites/:listingId.
- GET /reviews, POST /reviews with booking, rating and text. PUT /reviews/:id with rating and text or DELETE it. POST /reports takes review and text.
- GET /conversations, POST /conversations with listing. GET /messages/:conversationId, POST with text, PATCH to acknowledge. GET /notifications and PATCH /notifications/:id or /notifications/all.
- Socket.IO auth.token carries a session token. Server joins the verified local user's private room. Listen for notification and receipt. Emit presence with conversation ID and typing boolean to receive online and send typing to a participant. History remains on HTTP.

## Admin

GET /admin/stats or /admin/{users,listings,bookings,reviews,reports,categories,payments,audit} with optional q and page. POST /admin/categories with name. PATCH /admin/{users,listings,reviews,reports,categories}/:id with boolean value toggles suspension, hiding or resolution. Use booking PATCH for cancellation.
