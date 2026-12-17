// Customer details page (saved only on the customer's own device).
import { esc, normId, digits, setLogo, $ } from "../util.js";
import { keys, readJSON, writeJSON, fetchShop, shopError } from "../customer.js";

export async function mount(view, params) {
    const shopId = normId(params[0]);
    const res = await fetchShop(shopId);
    if (res.status !== "ok") { shopError(view, res.status); return; }
    const shop = res.shop;
    const K = keys(shopId);
    const editing = /[?&]edit=1/.test(location.hash);
    const existing = readJSON(K.user, null);

    if (existing && existing.name && !editing) { location.hash = "#/s/" + shopId; return; }

    document.title = (shop.name || "Shop") + " — Login";
    view.innerHTML =
        '<div class="login-page"><div class="login-card">' +
            '<img id="lgLogo" class="login-logo" alt="Logo" style="visibility:hidden;">' +
            '<h1 class="login-title">' + esc(shop.name || "Shop") + '</h1>' +
            '<p class="login-sub">' + esc(shop.tagline || "Welcome 👋") + '</p>' +
            '<div class="login-form">' +
                '<label>Your Name</label><input type="text" id="lgName" maxlength="60" placeholder="Enter your name">' +
                '<label>Phone Number</label>' +
                '<div class="phone-input"><span>+91</span><input type="tel" id="lgPhone" maxlength="10" inputmode="numeric" placeholder="10-digit mobile number"></div>' +
                '<label>Delivery Address</label><textarea id="lgAddr" rows="3" maxlength="300" placeholder="Flat, Building, Area"></textarea>' +
                '<div class="msg-err" id="lgErr"></div>' +
                '<button class="login-btn" id="lgBtn" style="margin-top:12px;">Continue →</button>' +
            '</div>' +
            '<p class="login-note">Your information stays only on your device.</p>' +
            '<p style="margin-top:12px;"><a href="#/" class="hint">← All shops</a></p>' +
        '</div></div>';

    setLogo($("#lgLogo", view), shop);
    if (existing) {
        $("#lgName", view).value = existing.name || "";
        $("#lgPhone", view).value = existing.phone || "";
        $("#lgAddr", view).value = existing.address || "";
    }

    function submit() {
        const name = $("#lgName", view).value.trim();
        const phone = digits($("#lgPhone", view).value);
        const address = $("#lgAddr", view).value.trim();
        const err = $("#lgErr", view);
        if (name.length < 2) { err.textContent = "Please enter your name."; return; }
        if (phone.length !== 10) { err.textContent = "Enter a valid 10-digit phone number."; return; }
        if (address.length < 5) { err.textContent = "Please enter your delivery address."; return; }
        writeJSON(K.user, { name: name, phone: phone, address: address });
        location.hash = "#/s/" + shopId;
    }
    $("#lgBtn", view).addEventListener("click", submit);
    view.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.tagName !== "TEXTAREA") submit(); });
}