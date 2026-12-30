# RentItOut

A Pakistan-focused rental and ride marketplace. Browse public offers, publish rentals or journeys, reserve dates or seats, exchange messages and track cash handovers. The interface uses PKR and Pakistan time.

[Source repository](https://github.com/FaheemAkbar12/RentItOut-Web-Engineering-Project)

## Run locally

Use Node 24 LTS and npm. From the root in PowerShell, run these commands once.

```powershell
npm.cmd install
Copy-Item .env.example .env
```

Skip the copy if .env already exists. Fill in the settings in [Setup](docs/SETUP.md), then run `npm.cmd run dev`. Open http://localhost:8000. The API listens on port 5000 by default. The sign-in page requires Clerk. Nothing is seeded.

## Project map

- frontend contains HTML entry points, Tailwind CSS and vanilla ES modules. Vite builds dist for Vercel.
- backend contains Express routes, Mongoose models, reservation transactions, Clerk verification, Cloudinary processing and Socket.IO. Run `npm.cmd start` for the API alone.
- tests contains Vitest, Supertest and Playwright checks. See [Testing](docs/TESTING.md).
- [HTTP and socket API](docs/API.md) and [Database](docs/DATABASE.md) describe contracts and policy defaults.
- [Deployment](docs/DEPLOYMENT.md) covers Render and Vercel. [Cleanup](CLEANUP_REPORT.md) lists retired files. [Tasks](TASKS.md) records release gaps.

## Limits

Cash records are owner acknowledgements. JazzCash and Easypaisa are disabled. No legacy records are imported. The current application needs a replica set and a single API instance for presence. Verify real account, storage and cross-browser workflows in staging before launch. No verified screenshots are included.
