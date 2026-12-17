// Shared helpers for the customer-facing views (store, login, orders).
import { db } from "./firebase.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { esc } from "./util.js";

// All browser storage is namespaced per shop so shops never mix data.
export function keys(shopId) {
    return {
        user: "user_" + shopId,
        cart: "cart_" + shopId,
        hist: "history_" + shopId,
        rev: "reviews_" + shopId
    };
}

export function readJSON(key, fallback) {
    try {
        const s = localStorage.getItem(key);
        return s ? JSON.parse(s) : fallback;
    } catch (e) { return fallback; }
}

export function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full or blocked */ }
}

export async function fetchShop(shopId) {
    if (!shopId) return { status: "missing" };
    try {
        const snap = await getDoc(doc(db, "shops", shopId));
        if (!snap.exists()) return { status: "missing" };
        const data = snap.data();
        if (data.active === false) return { status: "inactive" };
        return { status: "ok", shop: Object.assign({ id: shopId }, data) };
    } catch (e) {
        console.error("Shop load failed:", e);
        return { status: "error" };
    }
}

export function shopError(view, status) {
    const msg = {
        missing: ["Shop not found", "This shop link is invalid."],
        inactive: ["Shop is currently closed", "This shop is not accepting orders right now."],
        error: ["Could not load the shop", "Please check your internet and try again."]
    }[status] || ["Something went wrong", "Please try again."];
    view.innerHTML = '<div class="view-error"><div style="font-size:48px;">🏪</div><h2>' + esc(msg[0]) +
        '</h2><p>' + esc(msg[1]) + '</p><a class="btn btn-primary" href="#/">See all shops</a></div>';
}