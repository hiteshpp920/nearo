// Nearo landing page: what it is, how it works, the list of shops, and the shop-owner pitch.
import { db } from "../firebase.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { esc, logoFallback, $ } from "../util.js";

export async function mount(view) {
    document.title = "Nearo — Order from local shops on WhatsApp";
    view.innerHTML =
        '<div class="lp">' +

        '<header class="lp-nav"><div class="lp-wrap lp-nav-in">' +
            '<a class="lp-logo" href="#/"><span class="lp-mark">N</span>Nearo</a>' +
            '<nav class="lp-links">' +
                '<button type="button" data-go="how">How it works</button>' +
                '<button type="button" data-go="shops">Shops</button>' +
                '<button type="button" data-go="owners">For shop owners</button>' +
            '</nav>' +
            '<div class="lp-nav-r">' +
                '<a class="lp-btn-line" href="#/owner">Log in</a>' +
                '<a class="lp-btn-white" href="#/apply">Open shop</a>' +
                '<button type="button" class="lp-burger" id="lpBurger" aria-label="Menu" aria-expanded="false"><i></i><i></i><i></i></button>' +
            '</div>' +
        '</div>' +
        '<div class="lp-menu" id="lpMenu">' +
            '<button type="button" data-go="how">How it works</button>' +
            '<button type="button" data-go="shops">Shops</button>' +
            '<button type="button" data-go="owners">For shop owners</button>' +
            '<a href="#/owner">Shop owner login</a>' +
        '</div></header>' +

        '<section class="lp-hero"><div class="lp-wrap lp-hero-in">' +
            '<div class="lp-hero-text">' +
                '<span class="lp-badge">📍 Local shops, one tap away</span>' +
                '<h1>Your neighbourhood shops, <em>on WhatsApp.</em></h1>' +
                '<p>Pick a shop near you, add what you need to the cart and send the order in one tap. No app to install, no sign-up.</p>' +
                '<div class="lp-search">' +
                    '<span aria-hidden="true">🔍</span>' +
                    '<input type="text" id="shopSearch" placeholder="Search a shop or area" autocomplete="off">' +
                    '<button type="button" data-go="shops">Find</button>' +
                '</div>' +
                '<ul class="lp-pills">' +
                    '<li><b id="lpCount">0</b> local shops</li><li>Cash on delivery</li><li>Home delivery</li>' +
                '</ul>' +
            '</div>' +
            '<div class="lp-mock" aria-hidden="true">' +
                '<div class="lp-mock-top"><i>🏪</i><div><b>Your Local Shop</b><small>Malwani, Mumbai</small></div></div>' +
                '<div class="lp-mock-row"><span>2 × Classmate Book</span><b>₹80</b></div>' +
                '<div class="lp-mock-row"><span>1 × Water Bottle</span><b>₹120</b></div>' +
                '<div class="lp-mock-row"><span>Delivery</span><b class="lp-free">FREE</b></div>' +
                '<div class="lp-mock-total"><span>Total</span><b>₹200</b></div>' +
                '<div class="lp-mock-btn">Send order on WhatsApp</div>' +
            '</div>' +
        '</div></section>' +

        '<section class="lp-sec" id="lp-how"><div class="lp-wrap">' +
            '<h2 class="lp-h2">How Nearo works</h2>' +
            '<p class="lp-sub">Three easy steps from your phone to your doorstep.</p>' +
            '<div class="lp-steps">' +
                '<div class="lp-step"><div class="lp-ico">🏪</div><b>Pick a shop</b><p>Choose a store near you from the list.</p></div>' +
                '<div class="lp-step"><div class="lp-ico">🛒</div><b>Fill your cart</b><p>Browse products with clear photos, prices and offers.</p></div>' +
                '<div class="lp-step"><div class="lp-ico">💬</div><b>Send on WhatsApp</b><p>Place the order. The shop confirms and delivers to you.</p></div>' +
            '</div>' +
        '</div></section>' +

        '<section class="lp-sec lp-sec-mint" id="lp-shops"><div class="lp-wrap">' +
            '<h2 class="lp-h2">Shops near you</h2>' +
            '<p class="lp-sub">Pick your area, then tap a shop to see its products.</p>' +
            '<div id="areaChips" class="lp-areas"></div>' +
            '<div id="shopList" class="lp-shops"><p class="hint">Loading shops…</p></div>' +
        '</div></section>' +

        '<section class="lp-sec" id="lp-owners"><div class="lp-wrap">' +
            '<div class="lp-owner">' +
                '<div class="lp-owner-t">' +
                    '<span class="lp-badge lp-badge-g">🏪 For shop owners</span>' +
                    '<h2 class="lp-h2" style="text-align:left;">Get your own online store</h2>' +
                    '<p class="lp-sub" style="text-align:left;">Reach customers in your area without building a website.</p>' +
                    '<a class="lp-btn-green" href="#/apply">Open your shop</a>' +
                '</div>' +
                '<ul class="lp-list">' +
                    '<li><i>✓</i><span><b>Your own shop page</b> with your name, logo and link</span></li>' +
                    '<li><i>✓</i><span><b>Add products yourself</b> with photos, prices and categories</span></li>' +
                    '<li><i>✓</i><span><b>Orders on your WhatsApp</b> and in your dashboard</span></li>' +
                    '<li><i>✓</i><span><b>Simple login</b> with your Shop ID and a 6-digit PIN</span></li>' +
                    '<li><i>✓</i><span><b>First month free</b>, then a small monthly fee</span></li>' +
                '</ul>' +
            '</div>' +
        '</div></section>' +

        '<footer class="lp-foot"><div class="lp-wrap">' +
            '<div class="lp-foot-logo"><span class="lp-mark">N</span>Nearo</div>' +
            '<div class="lp-foot-links"><a href="#/apply">Open your shop</a><a href="#/owner">Owner login</a>' +
                '<a href="https://wa.me/919321737571?text=Hi%20Nearo%2C%20I%20have%20a%20question." target="_blank" rel="noopener">Contact us</a></div>' +
            '<p>Made for local shops and their neighbours.</p>' +
            '<p style="margin-top:6px;opacity:.8;">Since 15 Dec 2026</p>' +
        '</div></footer>' +

        '</div>';

    // Smooth scroll (the router uses the URL hash, so plain #anchors would break it).
    function onClick(e) {
        const burger = e.target.closest("#lpBurger");
        if (burger) {
            const open = $("#lpMenu", view).classList.toggle("open");
            burger.setAttribute("aria-expanded", open ? "true" : "false");
            return;
        }
        const ar = e.target.closest("[data-area]");
        if (ar) { area = ar.dataset.area; drawChips(); draw(); return; }
        const b = e.target.closest("[data-go]");
        if (!b) return;
        $("#lpMenu", view).classList.remove("open");
        const el = $("#lp-" + b.dataset.go, view);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    view.addEventListener("click", onClick);

    let shops = [];
    let area = "";   // selected area (lower case); "" means all areas
    const list = $("#shopList", view);

    function areaOf(s) { return String(s.deliveryArea || s.address || "").trim(); }

    // One chip per distinct area (case-insensitive). Hidden when there is only one area.
    function drawChips() {
        const box = $("#areaChips", view);
        const seen = new Map();
        shops.forEach(function (s) {
            const a = areaOf(s);
            if (a && !seen.has(a.toLowerCase())) seen.set(a.toLowerCase(), a);
        });
        if (seen.size < 2) { box.innerHTML = ""; area = ""; return; }
        if (area && !seen.has(area)) area = "";
        box.innerHTML = '<button type="button" class="lp-area' + (area ? "" : " on") + '" data-area="">All areas</button>' +
            Array.from(seen).map(function (kv) {
                return '<button type="button" class="lp-area' + (area === kv[0] ? " on" : "") + '" data-area="' + esc(kv[0]) + '">📍 ' + esc(kv[1]) + '</button>';
            }).join("");
    }

    function draw() {
        const term = ($("#shopSearch", view).value || "").toLowerCase().trim();
        const shown = shops.filter(function (s) {
            if (area && areaOf(s).toLowerCase() !== area) return false;
            return !term || (s.name + " " + areaOf(s)).toLowerCase().indexOf(term) !== -1;
        });
        if (!shown.length) {
            list.innerHTML = '<p class="hint">' + (shops.length ? "No shop matches your search. Try another area or name." : "No shops yet. Be the first to open one!") + '</p>';
            return;
        }
        list.innerHTML = shown.map(function (s) {
            return '<a class="lp-shop" href="#/s/' + encodeURIComponent(s.id) + '">' +
                '<img src="' + esc(s.logo || logoFallback(s.name)) + '" alt="">' +
                '<div class="lp-shop-i"><div class="lp-shop-n">' + esc(s.name || s.id) + '</div>' +
                '<div class="lp-shop-a">📍 ' + esc(s.deliveryArea || s.address || "Local store") + '</div></div>' +
                '<span class="lp-visit">Visit →</span></a>';
        }).join("");
    }

    $("#shopSearch", view).addEventListener("input", draw);

    try {
        const snap = await getDocs(query(collection(db, "shops"), where("active", "==", true)));
        snap.forEach(function (d) { shops.push(Object.assign({ id: d.id }, d.data())); });
        shops.sort(function (a, b) { return String(a.name || a.id).localeCompare(String(b.name || b.id)); });
        $("#lpCount", view).textContent = shops.length;
        drawChips();
        draw();
    } catch (e) {
        console.error(e);
        list.innerHTML = '<p class="msg-err">Could not load shops. Please check your internet and refresh.</p>';
    }

    return function cleanup() { view.removeEventListener("click", onClick); };
}