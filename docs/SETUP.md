# Setup checklist

Run `npm.cmd run db:check` from the project root to verify the saved MongoDB connection independently of Clerk and Cloudinary. The check sends ping and hello commands without creating collections or indexes. An omitted database name defaults to rentitout. The check exits unsuccessfully for a different database, an unsupported topology or a failed connection. Never paste the connection string into a terminal command or chat.

1. Use the root .env only. backend/.env.example mirrors the root template for reference. Keep secrets out of VITE_ variables and source control.
2. Create a dedicated Atlas database and a database-scoped read/write user. Allow the developer or host IP. Set MONGODB_URI to the driver URI including the database name and URL-encoded credentials. Transactions and collection change streams are required.
3. In Clerk enable verified primary email, passwords and recovery. Configure Google OAuth if desired. Allow the frontend domain and redirects. Set CLERK_SECRET_KEY, CLERK_PUBLISHABLE_KEY, VITE_CLERK_PUBLISHABLE_KEY (same public key) and VITE_CLERK_DOMAIN (Clerk Frontend API hostname without protocol). The app uses [Clerk JS components](https://clerk.com/docs/js-frontend/getting-started/quickstart) and [Express middleware](https://clerk.com/docs/expressjs/getting-started/quickstart). Identity sync happens on first access and GET /me. No webhook is installed.
4. Listing photos use MongoDB by default. Monitor storage and bandwidth on your Atlas plan. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET together to use Cloudinary for new uploads. Existing photos remain readable.
5. Keep ALLOWED_ORIGINS as comma-separated exact browser origins and VITE_API_URL as the backend origin without a trailing slash. Match PORT. Confirm /health returns ready.
6. After first verified login, a trusted database operator can set admin to true on the specific market_user identified by the verified Clerk ID. Recheck the ID and reload. No public API assigns roles.
7. Decide fee and tax percentages and approve the booking and cash rules in DATABASE.md. No online provider credentials are used.
8. Clear any old prototype browser storage on previously used origins. Treat reused demo passwords as exposed and reset them at their original providers. No old password is read or migrated.

## Temporary API preview

With NODE_ENV=development, run `npm.cmd run api:preview` at the project root. This starts an empty, loopback-only MongoDB replica set and API. It ignores MONGODB_URI and discards data on exit. Without Clerk credentials, only public routes work and sockets are disabled. Try /health, /categories, /listings?kind=item and /listings?kind=ride. Run `npx.cmd vite` separately for the frontend. Stop the preview before running `npm.cmd run dev` with your configured database.

## Live authentication check

With the local development servers running on ports 8000 and 5000, run `node tests/auth-live.mjs`. This opt-in test uses Clerk development keys and email/password verification. It creates a random Clerk test account, checks that signup and subsequent login reach the dashboard with the same MongoDB profile, and signs out after each visit. Cleanup removes that test profile and account. An interrupted process can leave test data behind.

The local server and Vite also accept NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY as a fallback for a copied Clerk configuration. Vite can derive the default frontend hostname from the publishable key. Keep CLERK_SECRET_KEY server-side.
