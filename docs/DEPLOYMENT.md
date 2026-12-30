# Staging and deployment

1. Complete [setup](SETUP.md) with dedicated production credentials, backups and restricted Atlas network access. Use separate staging resources first.
2. On Render choose the repository root, Node 24, npm ci --omit=dev and npm start. Configure backend variables in the secret manager, NODE_ENV=production and /health as readiness path. Use one instance. Verify WebSocket upgrades. Set TRUST_PROXY=1 only behind exactly one trusted proxy that overwrites forwarding headers.
3. In Vercel use the repository root, npm ci, npm run build and dist. Set only the three public VITE_ settings using HTTPS for the API. Redeploy after changes. Set the final frontend origin in Render ALLOWED_ORIGINS and in Clerk. Do not upload the local archive or .env files.
4. Run the staging acceptance steps in TESTING.md. Check logs, CORS, permission failures, socket reconnects and media cleanup. Roll back to the previous build if needed. Keep database backups separate.
5. Before scaling beyond one process, add distributed rate limits and a Socket.IO adapter and coordinate change stream delivery.
