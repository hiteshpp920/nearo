// Tiny hash router: one site, many "pages", no server config needed.
//
//   #/                    home (list of shops)
//   #/s/<shopId>          a shop's storefront
//   #/s/<shopId>/login    customer details
//   #/s/<shopId>/orders   customer's order history
//   #/apply               "open your shop" request form
//   #/owner               shop owner login + dashboard
//   #/super               platform owner panel

const routes = [
    [/^#\/?$/, "./views/home.js"],
    [/^#\/s\/([^/?]+)\/?$/, "./views/shop.js"],
    [/^#\/s\/([^/?]+)\/login\/?$/, "./views/login.js"],
    [/^#\/s\/([^/?]+)\/orders\/?$/, "./views/orders.js"],
    [/^#\/apply\/?$/, "./views/apply.js"],
    [/^#\/owner\/?$/, "./views/owner.js"],
    [/^#\/super\/?$/, "./views/super.js"]
];

// Old links like index.html?shop=abc still work.
const legacyShop = new URLSearchParams(location.search).get("shop");
if (legacyShop && !location.hash) {
    history.replaceState(null, "", location.pathname + "#/s/" + encodeURIComponent(legacyShop));
}

let cleanup = null;
let token = 0;

async function render() {
    const my = ++token;
    if (cleanup) { try { cleanup(); } catch (e) { console.warn(e); } cleanup = null; }

    const app = document.getElementById("app");
    app.innerHTML = "";
    document.body.className = "";
    document.body.style.overflow = "";
    document.title = "Nearo";
    window.scrollTo(0, 0);

    const view = document.createElement("div");
    app.appendChild(view);

    const hash = location.hash.split("?")[0] || "#/";
    for (let i = 0; i < routes.length; i++) {
        const m = hash.match(routes[i][0]);
        if (!m) continue;
        try {
            const mod = await import(routes[i][1]);
            const params = m.slice(1).map(function (x) { return decodeURIComponent(x); });
            const fn = await mod.mount(view, params);
            if (my !== token) { if (typeof fn === "function") fn(); return; }
            cleanup = typeof fn === "function" ? fn : null;
        } catch (e) {
            console.error("View failed:", e);
            if (my === token) {
                view.innerHTML = '<div class="view-error"><div style="font-size:48px;">⚠️</div>' +
                    '<h2>Something went wrong</h2><p>Please refresh the page. If it keeps happening, check your internet.</p>' +
                    '<a class="btn btn-primary" href="#/">Go to home</a></div>';
            }
        }
        return;
    }
    location.hash = "#/";
}

window.addEventListener("hashchange", render);
render();