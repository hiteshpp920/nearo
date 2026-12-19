# Nearo

A multi-shop ordering platform for local stores. **One website, many shops.** Each shop owner manages their own products and receives orders on their own WhatsApp number. The platform owner only tracks subscriptions and payments.

Built by **Hitesh Nikum**. It started as the website for Chirag Stationery (Malwani MHADA, Mumbai) and grew into a multi-tenant platform called Nearo.

**Live demo:** https://nearo-1jnq.onrender.com

## Features

**Customers**
- Landing page that explains how it works, with a searchable list of shops
- Product page in the style of grocery apps: swipeable photos (tap to zoom), price and discount, description, "more in this category", sticky Add to Cart bar
- Text and voice search, cart with free-delivery threshold, order sent on WhatsApp, order history
- No sign-up: name, phone and address are kept in the browser

**Shop owners**
- Log in with Shop ID + 6-digit PIN (real Firebase Authentication)
- Live orders with status buttons (Confirmed, Delivered, Cancelled)
- Add and edit products with up to 3 photos, categories, a custom product type under "Other", stock on/off
- Edit shop name, WhatsApp number, delivery area, delivery charge and logo
- Change PIN

**Platform owner (Super Admin)**
- Review "Open your shop" requests and turn one into a shop in one click
- Create shops and owner logins, record monthly payments (+30 days), enable or disable a shop, import old data, delete a shop

## How people use it

| Who | Where | What they do |
| --- | --- | --- |
| Customer | `#/` and `#/s/<shopId>` | Pick a shop, browse, add to cart, order on WhatsApp |
| Shop applicant | `#/apply` | Send a request to open a shop |
| Shop owner | `#/owner` | Manage products, orders and settings |
| Platform owner | `#/super` | Manage shops, requests and payments |

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | HTML, CSS, vanilla JavaScript (ES modules, no build step) |
| Routing | Small hash router (`js/app.js`), so it works on any static host |
| Database | Firebase Firestore (real-time `onSnapshot` listeners) |
| Login | Firebase Authentication (email/password) |
| Orders | WhatsApp click-to-chat (`wa.me`) + saved to Firestore for the owner dashboard |
| Hosting | Render Static Site (free) |

## Project structure

```
index.html              single page shell
css/style.css           all styles
js/app.js               hash router
js/firebase.js          Firebase config, super admin UID, owner email helper
js/util.js              shared helpers (escape HTML, toast, confirm box, image resize)
js/customer.js          customer helpers (storage keys, shop loading)
js/views/home.js        landing page + list of shops
js/views/apply.js       "open your shop" request form
js/views/shop.js        storefront, product page, cart, checkout, reviews, voice search
js/views/login.js       customer details page
js/views/orders.js      customer order history and cancel
js/views/owner.js       owner login and dashboard
js/views/super.js       platform owner panel
firestore.rules         Firestore security rules
```

## Data model

```
shops/{shopId}                 name, phone, address, ownerUid, active, ...   (public)
billing/{shopId}               monthlyFee, paidUntil   (platform owner + that shop's owner can read; only the platform owner writes)
shops/{shopId}/products/{id}   name, category, price, origPrice, image(s), stock, desc
shops/{shopId}/categories/{id} emoji, name
shops/{shopId}/orders/{id}     customerName, phone, address, items, total, status
shops/{shopId}/payments/{id}   amount, at          (platform owner only)
shopRequests/{id}              shopName, ownerName, phone, area, sells, status, createdAt
```

Customer cart, profile, reviews and order history live in the customer's own browser (`localStorage`), namespaced per shop.

## Security design

- Owners sign in through Firebase Authentication. The Shop ID becomes a login like `shopid@shops.localshops.app` (an internal address that is never shown to users and must not be changed, or existing logins break) and the PIN is the password. No passwords are stored in Firestore.
- `firestore.rules` lets an owner change only their own shop's products, categories, orders and public details. Billing lives in a separate `billing/{shopId}` document that the public cannot read, and login fields can be changed only by the platform owner (checked by UID).
- Customers can read shops and products, and can only create well-formed orders (field whitelist, size limits, status must be `Placed`).
- Shop requests can be created by anyone but only validated ones are accepted, and only the platform owner can read them. The form also has a hidden bot field and a 10-minute cooldown per device.
- Every value shown in the page is HTML-escaped to stop injection.
- The Firebase web config in `js/firebase.js` is public by design. Access is controlled by the security rules, not by hiding the config. As an extra layer, the API key is restricted to this site's domain (and localhost) in Google Cloud Console.

## Setup

1. Create a Firebase project, enable **Firestore** and **Authentication → Email/Password**.
2. Put your Firebase config in `js/firebase.js`.
3. In Firebase Authentication, add the platform owner user and copy its UID into `SUPER_UID` in `js/firebase.js` and in `firestore.rules`.
4. Run locally with VS Code Live Server (or any static server) and open `index.html`.
5. Log in at `#/super`, create shops, then publish `firestore.rules` in the Firebase console (only after every owner login works).
6. Deploy (see below).

## Deploy (Render Static Site)

1. Push this folder to a GitHub repository.
2. Render dashboard → **New → Static Site**, connect the repository, branch `main`.
3. Build command: _none_. Publish directory: `.` (the repository root). No environment variables are needed because there is no server-side secret.
4. Every `git push` to `main` redeploys the site automatically.
5. In Firebase Authentication → Settings → **Authorized domains**, add the Render domain.
6. Optional: restrict the API key by HTTP referrer in Google Cloud Console → APIs & Services → Credentials.

## Known limitations

- Orders are sent through WhatsApp, so there is no online payment yet.
- A customer cancelling an order notifies the shop by WhatsApp, but the owner dashboard status is not updated automatically.
- Resetting a forgotten owner PIN needs the platform owner to delete the user in Firebase Console and create the login again.
- Product images are stored as compressed base64 inside Firestore (1 MB document limit), so photos are limited to 3 per product.
- Deleting a shop does not delete its Firebase login. Remove it from the console.

## What I learned

Multi-tenant data design, Firebase Authentication and security rules, real-time listeners, a hash-based single-page router, validating untrusted input in security rules, and why client-side password checks are never enough.