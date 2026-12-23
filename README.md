# ChronoVault — Premium Watches & Smartwatches Store

React storefront and admin console built with Vite. The existing JSON Server API and `db.json` remain for local academic/demo use.

## Run locally

Use Node.js 20.19+ (or 22.12+) and npm:

1. Run `npm install`.
2. In one terminal, run `npm run api` to start the demo API at `http://localhost:3000`.
3. In another terminal, run `npm run dev` and open the URL printed by Vite (usually `http://localhost:5173`).

To create and inspect a production build, run `npm run build` and then `npm run preview`.

Customer demo: `customer@example.com` / `watch123`  
Admin demo: `admin@chronovault.com` / `admin123`

Customer routes include `/`, `/shop`, `/product?id=1`, `/login`, `/register`, `/cart`, `/wishlist`, `/checkout`, `/orders`, and `/profile`. Admin routes start at `/admin/login`.

## Deploy the frontend

The Vercel configuration builds the static site from `dist` and rewrites app routes to the React entry point.

1. Push this repository to a Git provider and import it into Vercel.
2. Set the build command to `npm run build` and output directory to `dist` (the checked-in `vercel.json` already supplies these).
3. Configure `VITE_API_URL` as the base URL of a separately hosted API before deploying.

The default API URL is `http://localhost:3000`, which is only for local development. The included JSON Server is a demo API, stores data in a local JSON file, and uses plaintext demo passwords; it is **not production-ready**. Static hosting does not deploy or persist that API. To make all account, cart, order, and admin features work after deployment, deploy a production API with persistent storage, appropriate authentication, and CORS configured for the frontend domain. No production API or hosted deployment has been provisioned.
