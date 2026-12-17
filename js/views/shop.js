// Customer storefront: products, search, cart, checkout (WhatsApp), reviews, zoom.
import { db } from "../firebase.js";
import {
    collection, onSnapshot, addDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { esc, normId, waNumber, setLogo, toast, confirmBox, $, $$ } from "../util.js";
import { keys, readJSON, writeJSON, fetchShop, shopError } from "../customer.js";

const HINDI = {
    "रंगीन पेंसिल": "color pencils", "क्रेयॉन": "crayons", "वाटर कलर": "water colors",
    "रंग": "water colors", "क्राफ्ट पेपर": "craft paper", "कागज": "craft paper",
    "नोटबुक": "notebook", "कॉपी": "notebook", "पानी की बोतल": "water bottle",
    "बोतल": "water bottle", "पेन": "pen", "गाड़ी": "car", "खिलौना": "toy"
};

const MIC_SVG = "<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='white'>" +
    "<path d='M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z'/>" +
    "<path d='M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z'/></svg>";

export async function mount(view, params) {
    const shopId = normId(params[0]);
    view.innerHTML = '<div class="view-error"><div style="font-size:40px;">⏳</div><p>Loading shop…</p></div>';

    const res = await fetchShop(shopId);
    if (res.status !== "ok") { shopError(view, res.status); return; }
    const shop = res.shop;
    const K = keys(shopId);
    const user = readJSON(K.user, null);
    if (!user || !user.name) { location.hash = "#/s/" + shopId + "/login"; return; }

    const base = "#/s/" + shopId;
    const wa = waNumber(shop.phone);
    const freeAbove = Number(shop.freeDeliveryAbove) >= 0 && shop.freeDeliveryAbove !== undefined && shop.freeDeliveryAbove !== "" ? Number(shop.freeDeliveryAbove) : 100;
    const charge = shop.deliveryCharge !== undefined && shop.deliveryCharge !== "" && !isNaN(Number(shop.deliveryCharge)) ? Number(shop.deliveryCharge) : 10;

    let products = [];
    let cats = [];
    let cart = readJSON(K.cart, {});
    let reviews = readJSON(K.rev, {});
    let term = "";
    let stars = 0;
    let placing = false;
    let recog = null;

    document.title = shop.name || "Shop";

    const trust = [];
    if (shop.since) trust.push("✔ Serving Since " + esc(shop.since));
    trust.push("✔ Free Delivery Above ₹" + freeAbove);
    trust.push("✔ Cash on Delivery");

    view.innerHTML =
        '<div class="header-section">' +
            '<img id="shLogo" class="logo" alt="" style="visibility:hidden;width:36px;height:36px;object-fit:contain;border-radius:6px;flex-shrink:0;">' +
            '<div class="header-search"><span class="search-icon">🔍</span>' +
                '<input type="text" id="q" placeholder="Search products...">' +
                '<button id="micBtn" class="mic-btn" data-act="mic" title="Voice Search">' + MIC_SVG + '</button></div>' +
            '<div class="user-avatar-small" data-act="profile">' + esc(user.name.charAt(0).toUpperCase()) + '</div>' +
        '</div>' +
        '<div class="hero">' +
            '<h1>' + esc(shop.heroTitle || ("Welcome to " + (shop.name || "our shop"))) + '</h1>' +
            '<p>' + esc(shop.tagline || "Fast Delivery • Best Prices • Trusted Local Store") + '</p>' +
            '<button class="shop-btn" data-act="goshop">Shop Now</button>' +
            '<p class="delivery-line">🚚 ' + (shop.deliveryArea ? "Same Day Delivery in " + esc(shop.deliveryArea) : "Same Day Delivery") + '</p>' +
            '<div class="hero-trust">' + trust.map(function (t) { return "<span>" + t + "</span>"; }).join("") + '</div>' +
        '</div>' +
        '<div id="prodArea" class="products-section" style="padding:0 12px;"><p class="hint" style="text-align:center;padding:40px;">Loading products… ⏳</p></div>' +
        '<div class="footer" style="margin-bottom:64px;">' +
            '<p>📍 ' + esc(shop.name || "") + (shop.address ? " • " + esc(shop.address) : "") + '</p>' +
            (wa ? '<p>📞 <a href="tel:+' + esc(wa) + '">+91 ' + esc(wa.slice(2)) + '</a></p>' : '') +
            '<p><a href="#/" style="font-size:12px;">Powered by Nearo</a></p>' +
        '</div>' +
        (wa ? '<a class="whatsapp-btn" target="_blank" rel="noopener" href="https://wa.me/' + esc(wa) + '">💬 WhatsApp</a>' : '') +

        '<div class="bottom-nav">' +
            '<a href="#" class="bottom-nav-item active" data-act="top"><span>🏠</span><span>Home</span></a>' +
            '<a href="#" class="bottom-nav-item" data-act="goshop"><span>🛍</span><span>Shop</span></a>' +
            '<a href="#" class="bottom-nav-item" data-act="cart"><span>🛒</span><span>Cart <span id="navCount" style="display:none;background:#ef4444;color:white;border-radius:50%;padding:1px 5px;font-size:10px;"></span></span></a>' +
            '<a href="' + base + '/orders" class="bottom-nav-item"><span>📦</span><span>My Orders</span></a>' +
            '<a href="#" class="bottom-nav-item" data-act="profile"><span>👤</span><span>Profile</span></a>' +
        '</div>' +

        '<div id="cartOv" class="cart-overlay" data-act="closecart"></div>' +
        '<div id="cartDr" class="cart-drawer">' +
            '<div class="cart-drawer-header"><h3>🛒 My Cart</h3><button class="cart-close-btn" data-act="closecart">✕</button></div>' +
            '<div id="cartEmpty" class="cart-empty"><div style="font-size:48px;">🛒</div><p>Your cart is empty</p><p style="font-size:13px;color:#9ca3af;">Add items to get started!</p></div>' +
            '<ul id="cartList"></ul>' +
            '<div class="cart-summary" id="cartSum" style="display:none;">' +
                '<div class="summary-row"><span>Subtotal</span><span>₹<span id="sSub">0</span></span></div>' +
                '<div class="summary-row"><span>Delivery</span><span id="sDel">₹0</span></div>' +
                '<div class="summary-row total-row"><span>Total</span><span>₹<span id="sTot">0</span></span></div>' +
                '<p class="free-delivery-note" id="sNote" style="display:none;"></p>' +
            '</div>' +
            '<div id="cartAct" style="display:none;"><button class="place-order-btn" data-act="checkout">Proceed to Checkout →</button>' +
            '<button class="clear-cart-btn" data-act="clearcart">🗑 Clear Cart</button></div>' +
        '</div>' +

        '<div id="coOv" class="cart-overlay" data-act="closeco"></div>' +
        '<div id="coDr" class="cart-drawer">' +
            '<div class="cart-drawer-header"><button class="cart-close-btn" data-act="closeco">←</button><h3>📋 Checkout</h3><div></div></div>' +
            '<div style="padding:0 4px;">' +
                '<h4 style="font-size:14px;color:#6b7280;margin-bottom:12px;">Delivery Details</h4>' +
                '<input type="text" id="coName" placeholder="Your Name" class="checkout-input" maxlength="60">' +
                '<input type="tel" id="coPhone" placeholder="Your Phone Number" class="checkout-input" maxlength="10" inputmode="numeric">' +
                '<textarea id="coAddr" placeholder="Your Delivery Address" rows="3" class="checkout-input" maxlength="300" style="resize:none;"></textarea>' +
                '<h4 style="font-size:14px;color:#6b7280;margin:16px 0 12px;">💳 Payment Method</h4>' +
                '<label class="radio-label"><input type="radio" name="pay" value="Cash on Delivery" checked><span>Cash on Delivery</span></label>' +
                '<div class="cart-summary" style="margin-top:16px;">' +
                    '<div class="summary-row"><span>Subtotal</span><span>₹<span id="cSub">0</span></span></div>' +
                    '<div class="summary-row"><span>Delivery</span><span id="cDel">₹0</span></div>' +
                    '<div class="summary-row total-row"><span>Total</span><span>₹<span id="cTot">0</span></span></div>' +
                '</div>' +
                '<div class="msg-err" id="coErr"></div>' +
                '<button class="place-order-btn" id="placeBtn" data-act="place">✅ Place Order on WhatsApp</button>' +
            '</div>' +
        '</div>' +

        '<div id="profOv" class="review-modal-overlay" data-act="profbg"><div class="review-modal">' +
            '<h3>👤 My Profile</h3><div id="profBody"></div>' +
            '<div class="modal-btns" style="margin-top:16px;">' +
                '<button class="modal-submit-btn" data-act="editprof">✏️ Edit Info</button>' +
                '<button class="modal-cancel-btn" data-act="logout" style="color:#ef4444;border-color:#fca5a5;">Logout</button></div>' +
        '</div></div>' +

        '<div id="revOv" class="review-modal-overlay" data-act="revbg"><div class="review-modal">' +
            '<h3>⭐ Write a Review</h3><p class="product-label" id="revProd"></p>' +
            '<div class="modal-stars">' + [1, 2, 3, 4, 5].map(function (n) { return '<span class="modal-star" data-act="star" data-n="' + n + '">★</span>'; }).join("") + '</div>' +
            '<input type="text" id="revName" maxlength="40" placeholder="Your name (optional)">' +
            '<textarea id="revText" rows="3" maxlength="300" placeholder="Share your experience... (optional)"></textarea>' +
            '<div class="modal-btns"><button class="modal-submit-btn" data-act="sendrev">Submit Review</button>' +
            '<button class="modal-cancel-btn" data-act="closerev">Cancel</button></div>' +
        '</div></div>' +

        '<div id="pdpOv" class="pdp">' +
            '<div class="pdp-top"><button class="pdp-back" data-act="closepdp" aria-label="Back">←</button>' +
                '<span class="pdp-title" id="pdpTitle"></span>' +
                '<button class="pdp-cart" data-act="pdpcart" aria-label="Cart">🛒<b id="pdpCnt"></b></button></div>' +
            '<div class="pdp-body" id="pdpBody"></div>' +
            '<div class="pdp-bar" id="pdpBar"></div>' +
        '</div>' +

        '<div id="zoomOv" class="gallery">' +
            '<div class="gallery-top"><span id="galCount"></span><button class="gallery-close" data-act="closezoom">✕</button></div>' +
            '<div id="galTrack" class="gallery-track"></div>' +
            '<button class="gal-nav prev" data-act="galprev">‹</button><button class="gal-nav next" data-act="galnext">›</button>' +
            '<div id="galDots" class="gallery-dots"></div>' +
        '</div>';

    setLogo($("#shLogo", view), shop);

    // ───────────── helpers ─────────────
    function totals() {
        let sub = 0, n = 0;
        Object.keys(cart).forEach(function (id) { sub += cart[id].price * cart[id].qty; n += cart[id].qty; });
        const delivery = sub > 0 && sub < freeAbove ? charge : 0;
        return { sub: sub, n: n, delivery: delivery, total: sub + delivery };
    }
    function saveCart() { writeJSON(K.cart, cart); }

    function lockScroll(on) { document.body.style.overflow = on ? "hidden" : ""; }
    function open(id) { $("#" + id, view).classList.add("open"); lockScroll(true); }
    function close(id) { $("#" + id, view).classList.remove("open"); lockScroll(false); }

    // Keep the cart in sync with live products (price changes, deleted or out-of-stock items).
    function syncCart() {
        let changed = false;
        Object.keys(cart).forEach(function (id) {
            const p = products.find(function (x) { return x.fid === id; });
            if (!p || p.stock === false) { delete cart[id]; changed = true; return; }
            if (cart[id].price !== p.price || cart[id].name !== p.name) { cart[id].price = p.price; cart[id].name = p.name; changed = true; }
        });
        if (changed) saveCart();
    }

    // ───────────── product list ─────────────
    function matches(p) {
        if (!term) return true;
        let t = term;
        Object.keys(HINDI).some(function (h) { if (term.indexOf(h) !== -1) { t = HINDI[h]; return true; } return false; });
        return (p.name + " " + (p.desc || "") + " " + (p.category || "")).toLowerCase().indexOf(t) !== -1;
    }

    function starIcons(r) {
        let h = "";
        for (let i = 1; i <= 5; i++) {
            if (i <= Math.floor(r)) h += '<span class="star filled">★</span>';
            else if (i - r < 1) h += '<span class="star half">★</span>';
            else h += '<span class="star empty">☆</span>';
        }
        return h;
    }

    function productImages(p) {
        return Array.isArray(p.images) && p.images.length ? p.images : (p.image ? [p.image] : []);
    }

    function card(p) {
        const imgs = productImages(p);
        const oos = p.stock === false;
        const save = (Number(p.origPrice) || 0) - (Number(p.price) || 0);
        let media;
        if (imgs.length === 0) media = '<div class="product-image" style="display:flex;align-items:center;justify-content:center;font-size:40px;">📦</div>';
        else media = '<div class="img-wrap"><img src="' + esc(imgs[0]) + '" class="product-image" data-act="pdp" data-pid="' + esc(p.fid) +
            '" alt="" decoding="async" onerror="this.style.opacity=0">' +
            (imgs.length > 1 ? '<span class="img-count">🖼 ' + imgs.length + '</span>' : '') + '</div>';

        const rs = reviews[p.name] || [];
        const avg = rs.length ? (rs.reduce(function (s, r) { return s + r.stars; }, 0) / rs.length) : 0;
        const rv = rs.length
            ? '<div class="avg-stars">' + starIcons(avg) + ' <span>' + avg.toFixed(1) + '</span><small>(' + rs.length + ')</small></div>'
            : '<div class="avg-stars no-review">No reviews yet</div>';

        return '<div class="product"' + (oos ? ' style="opacity:0.6;"' : '') + '>' + media +
            (oos ? '<div class="oos-badge">Out of Stock</div>' : '') +
            '<h3 data-act="pdp" data-pid="' + esc(p.fid) + '" style="cursor:pointer;">' + esc(p.name) + '</h3>' +
            (p.desc ? '<p class="product-desc">' + esc(p.desc) + '</p>' : '') +
            '<div class="price-box">' +
                (save > 0 ? '<span class="orig-price">₹' + esc(p.origPrice) + '</span>' : '') +
                '<span class="our-price">₹' + esc(p.price) + '</span>' +
                (save > 0 ? '<span class="save-badge">💰 Save ₹' + save + '</span>' : '') +
            '</div>' +
            '<div class="qty-box">' +
                '<button class="qty-btn" data-act="qty" data-id="' + esc(p.fid) + '" data-d="-1"' + (oos ? ' disabled style="opacity:.4"' : '') + '>−</button>' +
                '<span class="qty-display" data-qty="' + esc(p.fid) + '">' + (cart[p.fid] ? cart[p.fid].qty : 0) + '</span>' +
                '<button class="qty-btn" data-act="qty" data-id="' + esc(p.fid) + '" data-d="1"' + (oos ? ' disabled style="opacity:.4"' : '') + '>+</button>' +
            '</div>' +
            '<div class="review-section">' + rv +
                '<button class="write-review-btn" data-act="review" data-name="' + esc(p.name) + '">✍ Review</button></div>' +
        '</div>';
    }

    function drawProducts() {
        const area = $("#prodArea", view);
        if (!products.length) {
            area.innerHTML = '<div style="text-align:center;padding:40px;color:#9ca3af;"><div style="font-size:40px;">📦</div><p style="margin-top:10px;">No products yet. Check back soon!</p></div>';
            return;
        }
        const list = products.filter(matches);
        if (!list.length) { area.innerHTML = '<p style="text-align:center;font-weight:600;color:#e53e3e;margin:20px 0;">No product found 😔</p>'; return; }

        const groups = {};
        list.forEach(function (p) { const c = p.category || "Other"; (groups[c] = groups[c] || []).push(p); });
        const order = cats.map(function (c) { return c.name; }).filter(function (n) { return groups[n]; });
        Object.keys(groups).forEach(function (n) { if (order.indexOf(n) === -1) order.push(n); });

        area.innerHTML = order.map(function (name) {
            const c = cats.find(function (x) { return x.name === name; });
            return '<h2 class="category-title">' + esc(c ? c.emoji : "📦") + " " + esc(name) + '</h2>' +
                '<div class="category-row">' + groups[name].map(card).join("") + '</div>';
        }).join("");
    }

    // ───────────── cart UI ─────────────
    function drawCart() {
        const ids = Object.keys(cart);
        const t = totals();
        $("#cartEmpty", view).style.display = ids.length ? "none" : "block";
        $("#cartSum", view).style.display = ids.length ? "block" : "none";
        $("#cartAct", view).style.display = ids.length ? "block" : "none";
        $("#cartList", view).innerHTML = ids.map(function (id) {
            return '<li><span class="item-name">' + esc(cart[id].name) + ' × ' + cart[id].qty + '</span>' +
                '<span class="item-price">₹' + (cart[id].price * cart[id].qty) + '</span>' +
                '<button class="remove-btn" data-act="remove" data-id="' + esc(id) + '">✕</button></li>';
        }).join("");
        $("#sSub", view).textContent = t.sub;
        $("#sTot", view).textContent = t.total;
        const del = $("#sDel", view);
        del.textContent = t.delivery > 0 ? "₹" + t.delivery : (t.sub >= freeAbove && t.sub > 0 ? "FREE 🎉" : "₹0");
        del.style.color = t.delivery > 0 ? "#ef4444" : (t.sub >= freeAbove && t.sub > 0 ? "#16a34a" : "");
        const note = $("#sNote", view);
        note.style.display = t.delivery > 0 ? "block" : "none";
        note.textContent = "Add ₹" + (freeAbove - t.sub) + " more for FREE delivery!";
        const badge = $("#navCount", view);
        badge.textContent = t.n;
        badge.style.display = t.n > 0 ? "inline" : "none";
        $$("[data-qty]", view).forEach(function (el) { el.textContent = cart[el.dataset.qty] ? cart[el.dataset.qty].qty : 0; });
        drawPdpBar();
    }

    function changeQty(id, d) {
        const p = products.find(function (x) { return x.fid === id; });
        if (!p) return;
        if (p.stock === false && d > 0) return;
        const q = (cart[id] ? cart[id].qty : 0) + d;
        if (q <= 0) delete cart[id];
        else cart[id] = { name: p.name, price: p.price, qty: Math.min(q, 99) };
        saveCart();
        drawCart();
    }

    function openCheckout() {
        if (!Object.keys(cart).length) { toast("Your cart is empty.", false); return; }
        close("cartOv"); close("cartDr");
        const t = totals();
        $("#cSub", view).textContent = t.sub;
        $("#cDel", view).textContent = t.delivery > 0 ? "₹" + t.delivery : "FREE 🎉";
        $("#cTot", view).textContent = t.total;
        if (!$("#coName", view).value) $("#coName", view).value = user.name;
        if (!$("#coPhone", view).value) $("#coPhone", view).value = user.phone;
        if (!$("#coAddr", view).value) $("#coAddr", view).value = user.address;
        $("#coErr", view).textContent = "";
        open("coOv"); open("coDr");
    }

    function placeOrder() {
        if (placing) return;
        const err = $("#coErr", view);
        const name = $("#coName", view).value.trim();
        const phone = $("#coPhone", view).value.replace(/\D/g, "");
        const address = $("#coAddr", view).value.trim();
        const payEl = view.querySelector('input[name="pay"]:checked');
        const payment = payEl ? payEl.value : "Cash on Delivery";

        if (name.length < 2) { err.textContent = "Please enter your name."; return; }
        if (phone.length !== 10) { err.textContent = "Enter a valid 10-digit phone number."; return; }
        if (address.length < 5) { err.textContent = "Please enter your delivery address."; return; }
        if (!Object.keys(cart).length) { err.textContent = "Your cart is empty."; return; }
        if (!wa) { err.textContent = "This shop has not set a WhatsApp number yet. Please call the shop."; return; }
        err.textContent = "";
        placing = true;

        const items = {};
        Object.keys(cart).forEach(function (id) {
            const c = cart[id];
            if (items[c.name]) items[c.name].qty += c.qty;
            else items[c.name] = { qty: c.qty, price: c.price };
        });
        const t = totals();

        // 1. Save in this customer's order history.
        const hist = readJSON(K.hist, []);
        hist.unshift({
            id: Date.now(), date: new Date().toLocaleString("en-IN"),
            name: name, phone: phone, address: address, payment: payment,
            items: items, subtotal: t.sub, delivery: t.delivery, total: t.total, status: "Placed"
        });
        writeJSON(K.hist, hist.slice(0, 20));

        // 2. Save in the shop owner's dashboard (does not block WhatsApp if it fails).
        addDoc(collection(db, "shops", shopId, "orders"), {
            customerName: name, phone: phone, address: address, payment: payment,
            items: items, subtotal: t.sub, delivery: t.delivery, total: t.total,
            status: "Placed", shopId: shopId, createdAt: serverTimestamp()
        }).catch(function (e) { console.warn("Order not saved to dashboard:", e); });

        // 3. WhatsApp message to the shop (opened right away so the browser allows it).
        let msg = "🛍 *New Order — " + (shop.name || shopId) + "*\n\n" +
            "👤 *Name:* " + name + "\n📞 *Phone:* " + phone + "\n📍 *Address:* " + address +
            "\n💳 *Payment:* " + payment + "\n\n*Order Items:*\n";
        Object.keys(items).forEach(function (n) {
            msg += "• " + n + " × " + items[n].qty + " = ₹" + (items[n].price * items[n].qty) + "\n";
        });
        msg += "\n🚚 *Delivery:* " + (t.delivery > 0 ? "₹" + t.delivery : "FREE") + "\n💰 *Grand Total: ₹" + t.total + "*";
        window.open("https://wa.me/" + wa + "?text=" + encodeURIComponent(msg), "_blank");

        cart = {};
        saveCart();
        drawCart();
        close("coOv"); close("coDr");
        toast("Order placed! Check My Orders for details.");
        placing = false;
    }

    // ───────────── profile / review / mic ─────────────
    function showProfile() {
        $("#profBody", view).innerHTML = '<div class="profile-info">' +
            '<div class="profile-row"><span>👤 Name</span><strong>' + esc(user.name) + '</strong></div>' +
            '<div class="profile-row"><span>📞 Phone</span><strong>+91 ' + esc(user.phone) + '</strong></div>' +
            '<div class="profile-row"><span>📍 Address</span><strong>' + esc(user.address) + '</strong></div></div>';
        $("#profOv", view).style.display = "flex";
    }

    function setStars(n) {
        stars = n;
        $$(".modal-star", view).forEach(function (s, i) { s.classList.toggle("selected", i < n); });
    }

    function startMic() {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) { toast("Voice search works in Chrome.", false); return; }
        try {
            const mic = $("#micBtn", view), input = $("#q", view);
            recog = new SR();
            recog.lang = "en-IN";
            recog.interimResults = true;
            recog.maxAlternatives = 5;
            mic.style.background = "#ef4444";
            mic.style.animation = "micPulse 0.8s infinite";
            input.placeholder = "Listening... speak now 🎤";
            input.value = "";
            function reset() { mic.innerHTML = MIC_SVG; mic.style.background = "#f97316"; mic.style.animation = ""; input.placeholder = "Search products..."; }
            recog.onresult = function (e) {
                let best = "", conf = -1;
                for (let i = e.resultIndex; i < e.results.length; i++) {
                    for (let j = 0; j < e.results[i].length; j++) {
                        if (e.results[i][j].confidence > conf) { conf = e.results[i][j].confidence; best = e.results[i][j].transcript; }
                    }
                }
                if (best) { input.value = best; input.dispatchEvent(new Event("input")); }
            };
            recog.onend = reset;
            recog.onerror = reset;
            recog.start();
        } catch (e) { console.warn("Mic failed:", e); toast("Could not start voice search.", false); }
    }

    // ───────────── image gallery (swipe, tap to zoom) ─────────────
    function galIndex() {
        const tr = $("#galTrack", view);
        return tr.clientWidth ? Math.round(tr.scrollLeft / tr.clientWidth) : 0;
    }
    function updateGal() {
        const n = $$(".gal-slide", view).length, i = galIndex();
        $("#galCount", view).textContent = n ? (i + 1) + " / " + n : "";
        $$(".gdot", view).forEach(function (d, k) { d.classList.toggle("active", k === i); });
        $(".gal-nav.prev", view).style.visibility = i > 0 ? "visible" : "hidden";
        $(".gal-nav.next", view).style.visibility = i < n - 1 ? "visible" : "hidden";
    }
    function openGallery(pid, start) {
        const p = products.find(function (x) { return x.fid === pid; });
        const imgs = p ? productImages(p) : [];
        if (!imgs.length) return;
        const tr = $("#galTrack", view);
        tr.classList.remove("zoomed");
        tr.innerHTML = imgs.map(function (src) {
            return '<div class="gal-slide" data-act="closezoom"><img src="' + esc(src) + '" alt="" draggable="false" data-act="galtoggle"></div>';
        }).join("");
        $("#galDots", view).innerHTML = imgs.length > 1 ? imgs.map(function () { return '<span class="gdot"></span>'; }).join("") : "";
        $("#zoomOv", view).classList.add("open");
        lockScroll(true);
        tr.scrollLeft = start * tr.clientWidth;
        updateGal();
    }
    function closeGallery() {
        $("#zoomOv", view).classList.remove("open");
        lockScroll(!!pdpId);
    }

    // ───────────── product detail page (photos on top, details below) ─────────────
    let pdpId = null;

    function pdpProduct() { return products.find(function (x) { return x.fid === pdpId; }); }

    function renderPdp() {
        const p = pdpProduct();
        if (!p) { closePdp(); return; }
        const imgs = productImages(p);
        const oos = p.stock === false;
        const price = Number(p.price) || 0, orig = Number(p.origPrice) || 0;
        const save = orig - price;
        const pct = save > 0 && orig > 0 ? Math.round(save / orig * 100) : 0;
        const rs = reviews[p.name] || [];
        const avg = rs.length ? rs.reduce(function (s, r) { return s + r.stars; }, 0) / rs.length : 0;
        const cat = p.category || "Other";
        const more = products.filter(function (x) { return x.fid !== p.fid && (x.category || "Other") === cat; }).slice(0, 12);

        const media = imgs.length
            ? '<div class="pdp-media"><div class="pdp-track">' + imgs.map(function (src, i) {
                return '<div class="pdp-slide"><img src="' + esc(src) + '" alt="" decoding="async" data-act="zoom" data-pid="' + esc(p.fid) + '" data-i="' + i + '"></div>';
            }).join("") + '</div>' +
              (pct > 0 ? '<span class="pdp-off">' + pct + '% OFF</span>' : '') +
              (imgs.length > 1 ? '<span class="pdp-count" id="pdpCount">1 / ' + imgs.length + '</span>' +
                '<div class="pdp-dots" id="pdpDots">' + imgs.map(function () { return '<span class="gdot"></span>'; }).join("") + '</div>' : '') +
              '</div>'
            : '<div class="pdp-media pdp-noimg">📦</div>';

        $("#pdpTitle", view).textContent = p.name || "";
        $("#pdpBody", view).innerHTML = media +
            '<div class="pdp-info">' +
                '<div class="pdp-cat">' + esc(cat) + '</div>' +
                '<h2 class="pdp-name">' + esc(p.name) + '</h2>' +
                '<div class="pdp-prices"><span class="pdp-price">₹' + esc(price) + '</span>' +
                    (save > 0 ? '<span class="pdp-orig">₹' + esc(orig) + '</span><span class="save-badge">💰 Save ₹' + save + '</span>' : '') + '</div>' +
                '<div class="pdp-tax">Inclusive of all taxes</div>' +
                '<span class="' + (oos ? "stock-out" : "stock-in") + '">' + (oos ? "❌ Out of Stock" : "✅ In Stock") + '</span>' +
                '<div class="pdp-rate">' + (rs.length
                    ? '<div class="avg-stars">' + starIcons(avg) + ' <span>' + avg.toFixed(1) + '</span><small>(' + rs.length + ')</small></div>'
                    : '<div class="avg-stars no-review">No reviews yet</div>') +
                    '<button class="write-review-btn" data-act="review" data-name="' + esc(p.name) + '">✍ Review</button></div>' +
            '</div>' +
            (p.desc ? '<div class="pdp-section"><h3>Product Details</h3><p class="pdp-desc">' + esc(p.desc) + '</p></div>' : '') +
            (more.length ? '<div class="pdp-section"><h3>More in ' + esc(cat) + '</h3><div class="pdp-more">' + more.map(function (x) {
                const im = productImages(x)[0];
                return '<div class="pdp-mini" data-act="pdp" data-pid="' + esc(x.fid) + '">' +
                    (im ? '<img src="' + esc(im) + '" alt="" loading="lazy" decoding="async">' : '<div class="pdp-mini-ph">📦</div>') +
                    '<div class="pdp-mini-name">' + esc(x.name) + '</div>' +
                    '<div class="pdp-mini-price">₹' + esc(x.price) + '</div></div>';
            }).join("") + '</div></div>' : '');

        const tr = $(".pdp-track", view);
        if (tr) tr.addEventListener("scroll", function () {
            const i = tr.clientWidth ? Math.round(tr.scrollLeft / tr.clientWidth) : 0;
            const c = $("#pdpCount", view);
            if (c) c.textContent = (i + 1) + " / " + imgs.length;
            $$("#pdpDots .gdot", view).forEach(function (d, k) { d.classList.toggle("active", k === i); });
        }, { passive: true });
        const d0 = $("#pdpDots .gdot", view);
        if (d0) d0.classList.add("active");
        drawPdpBar();
    }

    function drawPdpBar() {
        const bar = $("#pdpBar", view);
        if (!bar) return;
        const t = totals();
        const cnt = $("#pdpCnt", view);
        if (cnt) { cnt.textContent = t.n; cnt.style.display = t.n > 0 ? "inline-block" : "none"; }
        const p = pdpId ? pdpProduct() : null;
        if (!p) { bar.innerHTML = ""; return; }
        const q = cart[p.fid] ? cart[p.fid].qty : 0;
        if (p.stock === false) { bar.innerHTML = '<button class="pdp-add" disabled>Out of Stock</button>'; return; }
        if (q === 0) {
            bar.innerHTML = '<button class="pdp-add" data-act="qty" data-id="' + esc(p.fid) + '" data-d="1">🛒 ADD TO CART</button>';
        } else {
            bar.innerHTML = '<div class="pdp-step">' +
                '<button data-act="qty" data-id="' + esc(p.fid) + '" data-d="-1">−</button><span>' + q + '</span>' +
                '<button data-act="qty" data-id="' + esc(p.fid) + '" data-d="1">+</button></div>' +
                '<button class="pdp-add" data-act="pdpcart">VIEW CART · ₹' + t.total + '</button>';
        }
    }

    function openPdp(pid) {
        if (!products.some(function (x) { return x.fid === pid; })) return;
        pdpId = pid;
        renderPdp();
        $("#pdpOv", view).classList.add("open");
        $("#pdpBody", view).scrollTop = 0;
        lockScroll(true);
    }

    function closePdp() {
        pdpId = null;
        $("#pdpOv", view).classList.remove("open");
        lockScroll(false);
    }
    function galGo(d) {
        const tr = $("#galTrack", view);
        tr.scrollTo({ left: (galIndex() + d) * tr.clientWidth, behavior: "smooth" });
    }

    // ───────────── events ─────────────
    view.addEventListener("click", async function (e) {
        const t = e.target.closest("[data-act]");
        if (!t) return;
        const act = t.dataset.act;
        if (t.tagName === "A" && t.getAttribute("href") === "#") e.preventDefault();

        switch (act) {
            case "qty": changeQty(t.dataset.id, Number(t.dataset.d)); break;
            case "remove": delete cart[t.dataset.id]; saveCart(); drawCart(); break;
            case "pdp": openPdp(t.dataset.pid); break;
            case "closepdp": closePdp(); break;
            case "pdpcart": closePdp(); open("cartOv"); open("cartDr"); break;
            case "zoom": openGallery(t.dataset.pid, Number(t.dataset.i) || 0); break;
            case "closezoom": closeGallery(); break;
            case "galprev": galGo(-1); break;
            case "galnext": galGo(1); break;
            case "galtoggle": {
                const slide = t.closest(".gal-slide");
                const on = slide.classList.toggle("zoomed");
                $("#galTrack", view).classList.toggle("zoomed", on);
                if (on) {
                    slide.scrollLeft = (slide.scrollWidth - slide.clientWidth) / 2;
                    slide.scrollTop = (slide.scrollHeight - slide.clientHeight) / 2;
                }
                break;
            }
            case "cart": open("cartOv"); open("cartDr"); break;
            case "closecart": close("cartOv"); close("cartDr"); break;
            case "checkout": openCheckout(); break;
            case "closeco": close("coOv"); close("coDr"); break;
            case "clearcart":
                if (await confirmBox("🗑", "Clear Cart?", "All items will be removed.", "Clear")) { cart = {}; saveCart(); drawCart(); }
                break;
            case "place": placeOrder(); break;
            case "top": window.scrollTo({ top: 0, behavior: "smooth" }); break;
            case "goshop": $("#prodArea", view).scrollIntoView({ behavior: "smooth" }); break;
            case "mic": startMic(); break;
            case "profile": showProfile(); break;
            case "profbg": if (e.target === t) t.style.display = "none"; break;
            case "editprof": location.hash = base + "/login?edit=1"; break;
            case "logout":
                if (await confirmBox("👋", "Logout?", "You will need to enter your details again.", "Logout")) {
                    try { localStorage.removeItem(K.user); } catch (err) { /* ignore */ }
                    location.hash = base + "/login";
                }
                break;
            case "review":
                $("#revProd", view).textContent = t.dataset.name;
                $("#revProd", view).dataset.name = t.dataset.name;
                $("#revText", view).value = ""; $("#revName", view).value = "";
                setStars(0);
                $("#revOv", view).style.display = "flex";
                break;
            case "star": setStars(Number(t.dataset.n)); break;
            case "closerev": $("#revOv", view).style.display = "none"; break;
            case "revbg": if (e.target === t) t.style.display = "none"; break;
            case "sendrev": {
                if (!stars) { toast("Please select a star rating.", false); break; }
                const pname = $("#revProd", view).dataset.name;
                (reviews[pname] = reviews[pname] || []).push({
                    stars: stars, text: $("#revText", view).value.trim(),
                    name: $("#revName", view).value.trim() || "Anonymous",
                    date: new Date().toLocaleDateString("en-IN")
                });
                writeJSON(K.rev, reviews);
                $("#revOv", view).style.display = "none";
                drawProducts();
                if (pdpId) { const sc = $("#pdpBody", view).scrollTop; renderPdp(); $("#pdpBody", view).scrollTop = sc; }
                toast("Thanks for your review! ⭐");
                break;
            }
        }
    });

    $("#galTrack", view).addEventListener("scroll", updateGal, { passive: true });
    $("#q", view).addEventListener("input", function () { term = this.value.toLowerCase().trim(); drawProducts(); });

    function onKey(e) {
        if (e.key !== "Escape") return;
        if ($("#zoomOv", view).classList.contains("open")) { closeGallery(); return; }
        closePdp();
        close("cartOv"); close("cartDr"); close("coOv"); close("coDr");
    }
    document.addEventListener("keydown", onKey);

    // ───────────── live data ─────────────
    const unsubP = onSnapshot(collection(db, "shops", shopId, "products"), function (snap) {
        products = [];
        snap.forEach(function (d) { products.push(Object.assign({ fid: d.id }, d.data())); });
        products.sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
        syncCart();
        drawProducts();
        if (pdpId && !pdpProduct()) closePdp();
        drawCart();
    }, function (e) {
        console.error("Products listener failed:", e);
        $("#prodArea", view).innerHTML = '<p class="msg-err" style="text-align:center;padding:30px;">Could not load products. Please refresh.</p>';
    });
    const unsubC = onSnapshot(collection(db, "shops", shopId, "categories"), function (snap) {
        cats = [];
        snap.forEach(function (d) { cats.push(Object.assign({ id: d.id }, d.data())); });
        drawProducts();
    }, function (e) { console.warn("Categories listener failed:", e); });

    drawCart();

    return function cleanup() {
        unsubP(); unsubC();
        document.removeEventListener("keydown", onKey);
        try { if (recog) recog.abort(); } catch (e) { /* ignore */ }
        lockScroll(false);
    };
}