// "Open your shop" application form. Anyone can send a request; the platform owner
// reviews it in the Super Admin panel and creates the shop + login.
import { db } from "../firebase.js";
import { collection, addDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { digits, $ } from "../util.js";

const LAST_KEY = "apply_last_sent";
const COOLDOWN_MS = 10 * 60 * 1000;   // one request per device every 10 minutes

function lastSent() {
    try { return Number(localStorage.getItem(LAST_KEY)) || 0; } catch (e) { return 0; }
}

export function mount(view) {
    document.title = "Open your shop — Nearo";
    view.innerHTML =
        '<div class="lp"><header class="lp-nav"><div class="lp-wrap lp-nav-in">' +
            '<a class="lp-logo" href="#/"><span class="lp-mark">N</span>Nearo</a>' +
            '<a class="lp-btn-line" href="#/owner" style="margin-left:auto;display:inline-block;">Owner login</a>' +
        '</div></header>' +
        '<div class="page" style="padding-top:20px;max-width:520px;margin:0 auto;">' +
            '<div class="card" id="applyCard">' +
                '<h2>🏪 Open your shop on Nearo</h2>' +
                '<p class="hint" style="margin-bottom:14px;">Fill in your details. We will contact you on WhatsApp to set up your shop, your login and the monthly plan.</p>' +
                '<div class="field"><label>Shop Name *</label><input type="text" id="apShop" maxlength="60" placeholder="e.g. Ram General Store"></div>' +
                '<div class="field"><label>Your Name *</label><input type="text" id="apOwner" maxlength="60" placeholder="Owner name"></div>' +
                '<div class="field"><label>WhatsApp Number * (10 digits)</label><input type="tel" id="apPhone" maxlength="10" inputmode="numeric" placeholder="9876543210"></div>' +
                '<div class="field"><label>Area *</label><input type="text" id="apArea" maxlength="80" placeholder="e.g. Malwani MHADA, Mumbai"></div>' +
                '<div class="field"><label>What do you sell?</label><input type="text" id="apSells" maxlength="120" placeholder="e.g. Grocery, stationery, medicines"></div>' +
                '<input type="text" id="apWeb" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;" aria-hidden="true">' +
                '<div class="msg-err" id="apErr"></div>' +
                '<button class="btn btn-primary" id="apBtn" style="width:100%;">Send Request</button>' +
            '</div>' +
        '</div></div>';

    const err = $("#apErr", view), btn = $("#apBtn", view);

    btn.addEventListener("click", async function () {
        const shopName = $("#apShop", view).value.trim();
        const ownerName = $("#apOwner", view).value.trim();
        const phone = digits($("#apPhone", view).value);
        const area = $("#apArea", view).value.trim();
        const sells = $("#apSells", view).value.trim();

        if ($("#apWeb", view).value) return;                       // hidden field filled in = bot
        if (shopName.length < 2) { err.textContent = "Please enter your shop name."; return; }
        if (ownerName.length < 2) { err.textContent = "Please enter your name."; return; }
        if (phone.length !== 10) { err.textContent = "Enter a valid 10-digit WhatsApp number."; return; }
        if (area.length < 2) { err.textContent = "Please enter your area."; return; }
        if (Date.now() - lastSent() < COOLDOWN_MS) { err.textContent = "You already sent a request. Please wait a few minutes."; return; }

        err.textContent = ""; btn.disabled = true; btn.textContent = "Sending…";
        try {
            await addDoc(collection(db, "shopRequests"), {
                shopName: shopName, ownerName: ownerName, phone: phone, area: area,
                sells: sells, status: "New", createdAt: Date.now()
            });
            try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (e) { /* ignore */ }
            $("#applyCard", view).innerHTML =
                '<div style="text-align:center;padding:18px 6px;">' +
                    '<div style="font-size:52px;">✅</div>' +
                    '<h2 style="margin:10px 0 6px;">Request sent!</h2>' +
                    '<p class="hint">Thank you, ' + '<span id="apThanks"></span>' + '. We will contact you on WhatsApp soon.</p>' +
                    '<a class="btn btn-primary" href="#/" style="display:inline-block;margin-top:16px;">Back to home</a>' +
                '</div>';
            $("#apThanks", view).textContent = ownerName;
        } catch (e) {
            console.error(e);
            err.textContent = "Could not send your request. Please check your internet and try again.";
            btn.disabled = false; btn.textContent = "Send Request";
        }
    });
}