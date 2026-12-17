// Customer's own order history (stored on their device) + cancel via WhatsApp.
import { esc, normId, waNumber, setLogo, confirmBox, toast, $, $$ } from "../util.js";
import { keys, readJSON, writeJSON, fetchShop, shopError } from "../customer.js";

export async function mount(view, params) {
    const shopId = normId(params[0]);
    const res = await fetchShop(shopId);
    if (res.status !== "ok") { shopError(view, res.status); return; }
    const shop = res.shop;
    const K = keys(shopId);
    const user = readJSON(K.user, null);
    if (!user || !user.name) { location.hash = "#/s/" + shopId + "/login"; return; }

    document.title = "My Orders — " + (shop.name || "Shop");
    const base = "#/s/" + shopId;
    view.innerHTML =
        '<div class="header-section">' +
            '<img id="odLogo" class="logo" alt="" style="visibility:hidden;width:36px;height:36px;object-fit:contain;border-radius:6px;">' +
            '<span style="font-weight:700;">My Orders</span>' +
            '<div style="margin-left:auto;display:flex;gap:10px;align-items:center;">' +
                '<a href="' + base + '" class="header-link">🏠 Shop</a>' +
                '<button class="header-logout-btn" data-act="logout">Logout</button>' +
            '</div>' +
        '</div>' +
        '<div class="orders-page" style="padding-top:72px;">' +
            '<div class="user-card"><div class="user-info">' +
                '<div class="user-avatar">' + esc(user.name.charAt(0).toUpperCase()) + '</div>' +
                '<div><div class="user-name">' + esc(user.name) + '</div>' +
                '<div class="user-phone">📞 +91 ' + esc(user.phone) + '</div>' +
                '<div class="user-address">📍 ' + esc(user.address) + '</div></div>' +
            '</div></div>' +
            '<div class="orders-header"><h2>📦 Your Orders</h2><button class="clear-history-btn" data-act="clear">🗑 Clear All</button></div>' +
            '<div id="ordersList"></div>' +
        '</div>' +
        '<div class="footer" style="margin-bottom:64px;"><p>📍 ' + esc(shop.name || "") + (shop.address ? " • " + esc(shop.address) : "") + '</p></div>' +
        '<div class="bottom-nav">' +
            '<a href="' + base + '" class="bottom-nav-item"><span>🏠</span><span>Home</span></a>' +
            '<a href="' + base + '" class="bottom-nav-item"><span>🛍</span><span>Shop</span></a>' +
            '<a href="' + base + '/orders" class="bottom-nav-item active"><span>📦</span><span>My Orders</span></a>' +
            '<a href="' + base + '/login?edit=1" class="bottom-nav-item"><span>👤</span><span>Profile</span></a>' +
        '</div>';

    setLogo($("#odLogo", view), shop);

    function history() { return readJSON(K.hist, []); }

    function draw() {
        const list = history();
        const box = $("#ordersList", view);
        if (!list.length) {
            box.innerHTML = '<div class="empty-orders"><div style="font-size:60px;">📦</div><h3>No orders yet!</h3>' +
                '<p>Place your first order from our shop</p><a href="' + base + '" class="shop-now-btn">Shop Now</a></div>';
            return;
        }
        box.innerHTML = list.map(function (o) {
            const cancelled = o.status === "Cancelled";
            const items = Object.keys(o.items || {}).map(function (n) {
                const it = o.items[n];
                return '<div class="order-item-row"><span>' + esc(n) + '</span><span>x ' + esc(it.qty) +
                    '</span><span>₹' + esc(it.price * it.qty) + '</span></div>';
            }).join("");
            const badge = cancelled ? '<span class="order-badge badge-cancelled">❌ Cancelled</span>'
                                    : '<span class="order-badge">🕐 Placed</span>';
            const action = cancelled ? '<p class="cancelled-note">This order has been cancelled.</p>'
                : '<div class="order-action-btns"><button class="cancel-order-btn" data-act="cancel" data-id="' + esc(o.id) + '">❌ Cancel Order</button></div>';
            return '<div class="order-card-full">' +
                '<div class="order-card-top"><div><div class="order-num">Order #' + esc(String(o.id).slice(-5)) + '</div>' +
                '<div class="order-date-txt">📅 ' + esc(o.date) + '</div></div>' + badge + '</div>' +
                '<div class="order-items-list">' + items + '</div>' +
                '<div class="order-card-bottom"><div class="order-totals"><span>Delivery: ' +
                (o.delivery > 0 ? "₹" + esc(o.delivery) : "FREE") + '</span><span class="order-total-bold">Total: ₹' + esc(o.total) +
                '</span></div><div class="order-payment">💳 ' + esc(o.payment) + '</div></div>' + action + '</div>';
        }).join("");
    }

    view.addEventListener("click", async function (e) {
        const t = e.target.closest("[data-act]");
        if (!t) return;
        const act = t.dataset.act;

        if (act === "cancel") {
            const id = Number(t.dataset.id);
            const list = history();
            const order = list.find(function (o) { return o.id === id; });
            if (!order || order.status === "Cancelled") return;
            if (!(await confirmBox("❌", "Cancel Order?", "Your order will be cancelled.", "Yes, cancel"))) return;
            order.status = "Cancelled";
            writeJSON(K.hist, list);
            draw();
            const wa = waNumber(shop.phone);
            if (!wa) { toast("Order cancelled here, but the shop's WhatsApp number is missing.", false); return; }
            let msg = "❌ *ORDER CANCELLED*\n\nShop: " + (shop.name || shopId) + "\nOrder #" + String(order.id).slice(-5) +
                "\n📅 " + order.date + "\n\n👤 *Customer:* " + user.name + "\n📞 *Phone:* +91 " + user.phone + "\n\n*Items:*\n";
            Object.keys(order.items || {}).forEach(function (n) { msg += "• " + n + " x " + order.items[n].qty + "\n"; });
            msg += "\n💰 *Total was: ₹" + order.total + "*\n\n⚠️ Please do not process this order.";
            window.open("https://wa.me/" + wa + "?text=" + encodeURIComponent(msg), "_blank");
        }
        if (act === "clear") {
            if (await confirmBox("🗑", "Clear All?", "All order history on this device will be deleted.", "Clear")) {
                writeJSON(K.hist, []);
                draw();
            }
        }
        if (act === "logout") {
            if (await confirmBox("👋", "Logout?", "You will need to enter your details again.", "Logout")) {
                try { localStorage.removeItem(K.user); } catch (err) { /* ignore */ }
                location.hash = "#/s/" + shopId + "/login";
            }
        }
    });

    draw();
}