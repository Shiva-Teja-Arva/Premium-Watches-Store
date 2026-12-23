# Run the ChronoVault React app
1. Install Node.js 20.19+ (or 22.12+) and npm.
2. Open the premium-watch-store folder in VS Code.
3. Run `npm install`.
4. In a terminal, run `npm run api` and keep it open for the local demo API.
5. In another terminal, run `npm run dev` and open the URL printed by Vite.
6. Browse the store, sign in, add watches to the bag or wishlist, and place a demo order.
7. Open `/admin/login` to manage products, categories, users, and orders.

To build and preview for static deployment, run `npm run build` then `npm run preview`. Set `VITE_API_URL` to a separately hosted production API before deploying. The included JSON Server is only for local/demo use; see README for deployment limitations.
