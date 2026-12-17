// Small helpers used by all views.

export function $(sel, root) { return (root || document).querySelector(sel); }
export function $$(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

// Escape text before putting it into innerHTML (stops HTML injection).
export function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
}

// Shop IDs: lowercase letters, digits and underscore only.
export function normId(s) {
    return String(s || "").trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
}

export function digits(s) { return String(s || "").replace(/\D/g, ""); }

// Returns a WhatsApp-ready number (91XXXXXXXXXX) or "" when invalid.
export function waNumber(phone) {
    const d = digits(phone);
    if (d.length === 10) return "91" + d;
    if (d.length === 12 && d.indexOf("91") === 0) return d;
    return "";
}

export function logoFallback(name) {
    const letter = (String(name || "S").trim().charAt(0) || "S").toUpperCase();
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80">' +
        '<rect width="80" height="80" rx="16" fill="#1e3a8a"/>' +
        '<text x="40" y="54" font-size="42" font-family="Arial" font-weight="700" fill="#fff" text-anchor="middle">' +
        esc(letter) + '</text></svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

// Show the shop's own logo, or a letter badge. Never another shop's logo.
export function setLogo(img, shop) {
    if (!img) return;
    const fb = logoFallback((shop && shop.name) || (shop && shop.id) || "S");
    img.onerror = function () { img.onerror = null; img.src = fb; };
    img.src = shop && shop.logo ? shop.logo : fb;
    img.style.visibility = "visible";
}

export function toast(msg, ok) {
    let el = document.getElementById("toast");
    if (!el) {
        el = document.createElement("div");
        el.id = "toast";
        document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = "toast show " + (ok === false ? "err" : "ok");
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove("show"); }, 3800);
}

// Promise-based confirm popup (replaces the ugly browser confirm()).
export function confirmBox(icon, title, msg, yesLabel) {
    return new Promise(function (resolve) {
        const o = document.createElement("div");
        o.className = "modal-overlay";
        o.innerHTML =
            '<div class="modal-box" style="text-align:center;max-width:340px;">' +
            '<div style="font-size:42px;">' + esc(icon) + '</div>' +
            '<h3 style="color:#1e3a8a;margin:8px 0 6px;">' + esc(title) + '</h3>' +
            '<p class="hint" style="font-size:14px;margin-bottom:20px;">' + esc(msg) + '</p>' +
            '<div style="display:flex;gap:10px;">' +
            '<button class="btn btn-danger" style="flex:1;" data-y>' + esc(yesLabel || "Yes") + '</button>' +
            '<button class="btn btn-ghost" style="flex:1;" data-n>Cancel</button></div></div>';
        function done(v) { o.remove(); resolve(v); }
        o.querySelector("[data-y]").onclick = function () { done(true); };
        o.querySelector("[data-n]").onclick = function () { done(false); };
        o.addEventListener("click", function (e) { if (e.target === o) done(false); });
        document.body.appendChild(o);
    });
}

// Resize an image file and return a data URL (keeps Firestore docs small).
export function fileToDataUrl(file, max, quality, type) {
    max = max || 900; quality = quality || 0.8; type = type || "image/jpeg";
    return new Promise(function (resolve, reject) {
        if (!file || !/^image\//.test(file.type)) { reject(new Error("Please choose an image file.")); return; }
        const reader = new FileReader();
        reader.onerror = function () { reject(new Error("Could not read the file.")); };
        reader.onload = function (e) {
            const img = new Image();
            img.onerror = function () { reject(new Error("This image could not be opened.")); };
            img.onload = function () {
                let w = img.width, h = img.height;
                const big = Math.max(w, h);
                if (big > max) { const r = max / big; w = Math.round(w * r); h = Math.round(h * r); }
                const c = document.createElement("canvas");
                c.width = w; c.height = h;
                const ctx = c.getContext("2d");
                if (type === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); }
                ctx.drawImage(img, 0, 0, w, h);
                resolve(c.toDataURL(type, quality));
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

export function fmtDate(ms) {
    if (!ms) return "Not set";
    return new Date(ms).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}