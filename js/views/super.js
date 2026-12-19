// Platform owner panel: create shops, owner logins, payment tracking, migration.
import { db, auth, firebaseConfig, SUPER_UID, shopEmail } from "../firebase.js";
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
    getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, createUserWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
    doc, getDoc, getDocs, collection, onSnapshot, setDoc, updateDoc, deleteDoc, addDoc, deleteField, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { esc, normId, digits, logoFallback, toast, confirmBox, fmtDate, $ } from "../util.js";

const DAY = 24 * 60 * 60 * 1000;

// A second Firebase app instance lets us create owner accounts
// without logging the super admin out of the main one.
function secondaryAuth() {
    const existing = getApps().find(function (a) { return a.name === "secondary"; });
    return getAuth(existing || initializeApp(firebaseConfig, "secondary"));
}

async function createOwnerLogin(shopId, pin) {
    if (!/^\d{6}$/.test(pin)) throw new Error("PIN must be exactly 6 digits.");
    const sec = secondaryAuth();
    try {
        const cred = await createUserWithEmailAndPassword(sec, shopEmail(shopId), pin);
        const uid = cred.user.uid;
        await signOut(sec);
        return uid;
    } catch (e) {
        if (e.code === "auth/email-already-in-use") {
            throw new Error("A login already exists for '" + shopId + "'. To reset it: Firebase Console → Authentication → delete the user " +
                shopEmail(shopId) + ", then create the login again.");
        }
        throw e;
    }
}

export function mount(view) {
    document.title = "Super Admin — Nearo";
    document.body.classList.add("sa-body");
    let stop = null;

    const unsubAuth = onAuthStateChanged(auth, function (user) {
        if (stop) { stop(); stop = null; }
        if (!user) { showLogin(); return; }
        if (user.uid !== SUPER_UID) {
            // Do not sign out here: owner and super pages share one session, and a
            // background Super Admin tab must not log out a shop owner in another tab.
            showLogin("This account is not the platform owner.");
            return;
        }
        stop = startDashboard();
    });

    function showLogin(message) {
        view.innerHTML =
            '<div class="sa"><div class="sa-login"><div class="sa-card" style="max-width:380px;width:100%;text-align:center;">' +
                '<div style="font-size:40px;">🛡️</div><h1 style="font-size:22px;margin:8px 0 4px;">Super Admin</h1>' +
                '<p class="sa-hint" style="margin-bottom:22px;">Nearo Platform • Owner only</p>' +
                '<input type="email" id="saEmail" class="sa-input" placeholder="Email" autocomplete="username">' +
                '<input type="password" id="saPass" class="sa-input" placeholder="Password" autocomplete="current-password">' +
                '<button type="button" id="saShow" class="sa-ghost" style="margin:-4px 0 12px;">Show</button>' +
                '<div class="msg-err" id="saErr">' + esc(message || "") + '</div>' +
                '<button class="sa-btn" id="saBtn">Login →</button>' +
            '</div></div></div>';
        const err = $("#saErr", view), btn = $("#saBtn", view);
        async function go() {
            const email = $("#saEmail", view).value.trim(), pass = $("#saPass", view).value;
            if (!email || !pass) { err.textContent = "Enter email and password."; return; }
            err.textContent = ""; btn.disabled = true; btn.textContent = "Logging in…";
            try { await signInWithEmailAndPassword(auth, email, pass); }
            catch (e) {
                btn.disabled = false; btn.textContent = "Login →";
                err.textContent = e.code === "auth/too-many-requests" ? "Too many attempts. Try again later." : "Wrong email or password.";
            }
        }
        $("#saShow", view).addEventListener("click", function () {
            const p = $("#saPass", view), show = p.type === "password";
            p.type = show ? "text" : "password";
            this.textContent = show ? "Hide" : "Show";
        });
        btn.addEventListener("click", go);
        view.addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
    }

    function startDashboard() {
        let shops = [];
        const ac = new AbortController();

        view.innerHTML =
            '<div class="sa">' +
            '<div class="sa-header"><span style="font-size:24px;">🛡️</span><div><b>Super Admin</b><div class="sa-hint">Nearo Platform</div></div>' +
                '<button class="sa-ghost" style="margin-left:auto;" data-act="logout">Logout</button></div>' +
            '<div class="sa-body">' +
                '<div class="sa-stats">' +
                    '<div class="sa-card center"><div class="sa-num" id="sTot">0</div><div class="sa-hint">Shops</div></div>' +
                    '<div class="sa-card center"><div class="sa-num" id="sAct" style="color:#34d399;">0</div><div class="sa-hint">Active</div></div>' +
                    '<div class="sa-card center"><div class="sa-num" id="sDue" style="color:#f87171;">0</div><div class="sa-hint">Overdue</div></div>' +
                    '<div class="sa-card center"><div class="sa-num" id="sRev" style="color:#fb923c;">₹0</div><div class="sa-hint">Monthly</div></div>' +
                '</div>' +

                '<div class="sa-card"><h2>📨 Shop requests <span id="reqN" class="sa-hint"></span></h2><div id="reqList"><p class="sa-hint">Loading…</p></div></div>' +

                '<div class="sa-card" id="addCard"><h2>➕ Add New Shop</h2><div class="sa-grid">' +
                    '<div><label>Shop ID (letters, digits, _)</label><input class="sa-input" id="nId" placeholder="ram_grocery"></div>' +
                    '<div><label>Shop Name</label><input class="sa-input" id="nName" placeholder="Ram Grocery"></div>' +
                    '<div><label>Owner WhatsApp (10 digits)</label><input class="sa-input" id="nPhone" inputmode="numeric" maxlength="10" placeholder="9876543210"></div>' +
                    '<div><label>Owner PIN (6 digits)</label><input class="sa-input" id="nPin" inputmode="numeric" maxlength="6" placeholder="482913"></div>' +
                    '<div><label>Area</label><input class="sa-input" id="nArea" placeholder="Malwani MHADA"></div>' +
                    '<div><label>Monthly fee (₹)</label><input class="sa-input" id="nFee" type="number" value="100" min="0"></div>' +
                '</div><button class="sa-btn" style="margin-top:14px;" data-act="addshop" id="addShopBtn">➕ Create Shop</button></div>' +

                '<div class="sa-card"><h2>🏪 All Shops</h2><div id="shopList"><p class="sa-hint">Loading…</p></div></div>' +
            '</div></div>';

        // Billing (monthlyFee, paidUntil) lives in billing/{shopId}, which only the platform owner
        // and that shop's owner can read. The public shop document never holds it.
        let rawShops = null, billing = null;
        const migrating = new Set();

        function rebuild() {
            if (rawShops === null || billing === null) return;   // wait until both have loaded
            shops = rawShops.map(function (s) {
                const b = billing[s.id] || {};
                return Object.assign({}, s, {
                    monthlyFee: b.monthlyFee !== undefined ? b.monthlyFee : s.monthlyFee,
                    paidUntil: b.paidUntil !== undefined ? b.paidUntil : s.paidUntil
                });
            });
            shops.sort(function (a, b) { return String(a.name || a.id).localeCompare(String(b.name || b.id)); });
            draw();
            migrateOld();
        }

        // One-time move of billing fields from older public shop documents into billing/{shopId}.
        async function migrateOld() {
            for (const s of rawShops) {
                if (s.monthlyFee === undefined && s.paidUntil === undefined) continue;
                if (migrating.has(s.id)) continue;
                migrating.add(s.id);
                try {
                    if (!billing[s.id]) {
                        await setDoc(doc(db, "billing", s.id), { monthlyFee: Number(s.monthlyFee) || 0, paidUntil: s.paidUntil || 0 });
                    }
                    await updateDoc(doc(db, "shops", s.id), { monthlyFee: deleteField(), paidUntil: deleteField() });
                } catch (e) { console.warn("Billing migration failed for " + s.id, e); migrating.delete(s.id); }
            }
        }

        const unsub = onSnapshot(collection(db, "shops"), function (snap) {
            rawShops = [];
            snap.forEach(function (d) { rawShops.push(Object.assign({ id: d.id }, d.data())); });
            rebuild();
        }, function (e) { console.error(e); $("#shopList", view).innerHTML = '<p class="msg-err">Could not load shops.</p>'; });

        const unsubBill = onSnapshot(collection(db, "billing"), function (snap) {
            billing = {};
            snap.forEach(function (d) { billing[d.id] = d.data(); });
            rebuild();
        }, function (e) { console.error(e); $("#shopList", view).innerHTML = '<p class="msg-err">Could not load billing.</p>'; });

        // ----- shop requests (sent from the public #/apply form) -----
        let reqs = [];
        let fromReq = null;   // request being turned into a shop; removed once the shop exists

        const unsubReq = onSnapshot(collection(db, "shopRequests"), function (snap) {
            reqs = [];
            snap.forEach(function (d) { reqs.push(Object.assign({ id: d.id }, d.data())); });
            reqs.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
            drawReqs();
        }, function (e) {
            console.error(e);
            $("#reqList", view).innerHTML = '<p class="msg-err">Could not load requests. Publish the latest firestore.rules.</p>';
        });

        function drawReqs() {
            $("#reqN", view).textContent = reqs.length ? "(" + reqs.length + ")" : "";
            if (!reqs.length) { $("#reqList", view).innerHTML = '<p class="sa-hint">No new requests.</p>'; return; }
            $("#reqList", view).innerHTML = reqs.map(function (r) {
                return '<div class="sa-shop"><div class="sa-shop-info"><b>' + esc(r.shopName) + '</b>' +
                    '<div class="sa-hint">👤 ' + esc(r.ownerName) + ' • 📞 ' + esc(r.phone) + ' • 📍 ' + esc(r.area) + '</div>' +
                    (r.sells ? '<div class="sa-hint">🛒 ' + esc(r.sells) + '</div>' : '') +
                    '<div class="sa-hint">' + esc(fmtDate(r.createdAt)) + '</div></div>' +
                    '<div class="sa-actions">' +
                        '<a class="sa-ghost" target="_blank" rel="noopener" href="https://wa.me/91' + esc(r.phone) + '">💬 WhatsApp</a>' +
                        '<button class="sa-ghost" data-act="reqmake" data-rid="' + esc(r.id) + '">✅ Create shop</button>' +
                        '<button class="sa-ghost danger" data-act="reqdel" data-rid="' + esc(r.id) + '">🗑</button>' +
                    '</div></div>';
            }).join("");
        }

        function useRequest(r) {
            $("#nName", view).value = r.shopName || "";
            $("#nPhone", view).value = r.phone || "";
            $("#nArea", view).value = r.area || "";
            $("#nId", view).value = normId(r.shopName || "");
            fromReq = r.id;
            $("#addCard", view).scrollIntoView({ behavior: "smooth" });
            toast("Details filled in. Choose a 6-digit PIN and press Create Shop.");
        }

        function isOverdue(s) { return s.active !== false && s.paidUntil && s.paidUntil < Date.now(); }

        function draw() {
            const active = shops.filter(function (s) { return s.active !== false; });
            $("#sTot", view).textContent = shops.length;
            $("#sAct", view).textContent = active.length;
            $("#sDue", view).textContent = shops.filter(isOverdue).length;
            $("#sRev", view).textContent = "₹" + active.reduce(function (n, s) { return n + (Number(s.monthlyFee) || 0); }, 0);

            if (!shops.length) { $("#shopList", view).innerHTML = '<p class="sa-hint">No shops yet.</p>'; return; }
            $("#shopList", view).innerHTML = shops.map(function (s) {
                const hasLogin = !!s.ownerUid;
                const legacy = s.adminPassword !== undefined;
                return '<div class="sa-shop">' +
                    '<img src="' + esc(s.logo || logoFallback(s.name)) + '" alt="">' +
                    '<div class="sa-shop-info"><b>' + esc(s.name || s.id) + '</b>' +
                    '<div class="sa-hint">' + esc(s.id) + ' • 📞 ' + esc(s.phone || "N/A") + '</div>' +
                    '<div class="sa-badges">' +
                        '<span class="sa-badge ' + (s.active !== false ? "ok" : "bad") + '">' + (s.active !== false ? "Active" : "Disabled") + '</span>' +
                        '<span class="sa-badge ' + (isOverdue(s) ? "bad" : "plain") + '">📅 Paid until ' + esc(fmtDate(s.paidUntil)) + '</span>' +
                        '<span class="sa-badge plain">₹' + esc(s.monthlyFee || 0) + '/mo</span>' +
                        '<span class="sa-badge ' + (hasLogin ? "ok" : "warn") + '">' + (hasLogin ? "Owner login ✓" : "No owner login") + '</span>' +
                        (legacy ? '<span class="sa-badge bad">Old password stored</span>' : '') +
                    '</div></div>' +
                    '<div class="sa-actions">' +
                        '<a class="sa-ghost" href="#/s/' + esc(s.id) + '" target="_blank">Open</a>' +
                        '<button class="sa-ghost" data-act="paid" data-id="' + esc(s.id) + '">💰 Paid +30d</button>' +
                        (hasLogin ? '' : '<button class="sa-ghost" data-act="login" data-id="' + esc(s.id) + '">🔑 Create login</button>') +
                        '<button class="sa-ghost" data-act="edit" data-id="' + esc(s.id) + '">✏️ Edit</button>' +
                        '<button class="sa-ghost" data-act="toggle" data-id="' + esc(s.id) + '">' + (s.active !== false ? "Disable" : "Enable") + '</button>' +
                        '<button class="sa-ghost" data-act="import" data-id="' + esc(s.id) + '">📥 Import old data</button>' +
                        '<button class="sa-ghost danger" data-act="delete" data-id="' + esc(s.id) + '">🗑</button>' +
                    '</div></div>';
            }).join("");
        }

        function byId(id) { return shops.find(function (s) { return s.id === id; }); }

        view.addEventListener("click", async function (e) {
            const t = e.target.closest("[data-act]");
            if (!t) return;
            const act = t.dataset.act, id = t.dataset.id, s = id ? byId(id) : null;
            const rq = t.dataset.rid ? reqs.find(function (x) { return x.id === t.dataset.rid; }) : null;
            try {
                if (act === "logout") await signOut(auth);
                else if (act === "reqmake" && rq) useRequest(rq);
                else if (act === "reqdel" && rq) {
                    if (await confirmBox("🗑", "Delete request?", "Remove the request from " + rq.shopName + "?", "Delete")) {
                        await deleteDoc(doc(db, "shopRequests", rq.id));
                        if (fromReq === rq.id) fromReq = null;
                    }
                }
                else if (act === "addshop") await addShop(t);
                else if (act === "paid" && s) await markPaid(s);
                else if (act === "login" && s) await giveLogin(s);
                else if (act === "edit" && s) openEdit(s);
                else if (act === "toggle" && s) {
                    await updateDoc(doc(db, "shops", s.id), { active: s.active === false });
                    toast(s.active === false ? "Shop enabled ✅" : "Shop disabled.");
                }
                else if (act === "import" && s) await importOld(s);
                else if (act === "delete" && s) await removeShop(s);
            } catch (err) {
                console.error(err);
                toast(err.code === "permission-denied" ? "Permission denied. Log in again." : (err.message || "Something went wrong."), false);
            }
        }, { signal: ac.signal });

        async function addShop(btn) {
            const id = normId($("#nId", view).value);
            const name = $("#nName", view).value.trim();
            const phone = digits($("#nPhone", view).value);
            const pin = $("#nPin", view).value;
            const fee = Number($("#nFee", view).value);
            if (id.length < 3) { toast("Shop ID must be at least 3 characters.", false); return; }
            if (name.length < 2) { toast("Enter the shop name.", false); return; }
            if (phone.length !== 10) { toast("Owner WhatsApp must be 10 digits.", false); return; }
            if (!/^\d{6}$/.test(pin)) { toast("PIN must be exactly 6 digits.", false); return; }
            if (!(fee >= 0)) { toast("Enter a valid monthly fee.", false); return; }
            if ((await getDoc(doc(db, "shops", id))).exists()) { toast("This Shop ID already exists.", false); return; }

            btn.disabled = true; btn.textContent = "⏳ Creating…";
            try {
                const uid = await createOwnerLogin(id, pin);
                const area = $("#nArea", view).value.trim();
                await setDoc(doc(db, "shops", id), {
                    name: name, phone: phone, address: area, deliveryArea: area,
                    heroTitle: "Welcome to " + name, tagline: "Fast Delivery • Best Prices",
                    active: true, freeDeliveryAbove: 100, deliveryCharge: 10,
                    ownerUid: uid, createdAt: Date.now()
                });
                // Private billing record (first month free).
                await setDoc(doc(db, "billing", id), { monthlyFee: fee, paidUntil: Date.now() + 30 * DAY });
                ["nId", "nName", "nPhone", "nPin", "nArea"].forEach(function (x) { $("#" + x, view).value = ""; });
                if (fromReq) {
                    // The request has been handled: remove it from the list.
                    try { await deleteDoc(doc(db, "shopRequests", fromReq)); } catch (e) { console.warn(e); }
                    fromReq = null;
                }
                toast("Shop created ✅ Give the owner: Shop ID '" + id + "' and the PIN.");
            } finally { btn.disabled = false; btn.textContent = "➕ Create Shop"; }
        }

        async function markPaid(s) {
            const fee = Number(s.monthlyFee) || 0;
            if (!(await confirmBox("💰", "Record payment?", s.name + ": ₹" + fee + " received. Plan extends by 30 days.", "Yes, paid"))) return;
            const base = Math.max(Date.now(), s.paidUntil || 0);
            await setDoc(doc(db, "billing", s.id), { paidUntil: base + 30 * DAY }, { merge: true });
            await updateDoc(doc(db, "shops", s.id), { active: true });
            await addDoc(collection(db, "shops", s.id, "payments"), { amount: fee, at: Date.now() });
            toast("Payment recorded ✅");
        }

        function askPin(title) {
            return new Promise(function (resolve) {
                const o = document.createElement("div");
                o.className = "modal-overlay";
                o.innerHTML = '<div class="modal-box" style="max-width:340px;"><h3 style="color:#1e3a8a;margin-bottom:10px;">' + esc(title) + '</h3>' +
                    '<div class="field"><label>Owner PIN (6 digits)</label><input type="text" id="pinIn" inputmode="numeric" maxlength="6"></div>' +
                    '<div style="display:flex;gap:10px;"><button class="btn btn-primary" style="flex:1;" data-y>Create</button><button class="btn btn-ghost" style="flex:1;" data-n>Cancel</button></div></div>';
                o.querySelector("[data-y]").onclick = function () { const v = o.querySelector("#pinIn").value; o.remove(); resolve(v); };
                o.querySelector("[data-n]").onclick = function () { o.remove(); resolve(null); };
                document.body.appendChild(o);
            });
        }

        // Creates the owner's Firebase login for an existing shop and removes the old plain password.
        async function giveLogin(s) {
            const pin = await askPin("Create login for " + (s.name || s.id));
            if (pin === null) return;
            const uid = await createOwnerLogin(s.id, pin);
            await updateDoc(doc(db, "shops", s.id), { ownerUid: uid, adminPassword: deleteField() });
            toast("Owner login created ✅ Shop ID: " + s.id);
        }

        function openEdit(s) {
            const o = document.createElement("div");
            o.className = "modal-overlay";
            o.innerHTML = '<div class="modal-box"><h3 style="color:#1e3a8a;margin-bottom:12px;">✏️ Edit ' + esc(s.name || s.id) + '</h3>' +
                '<div class="field"><label>Shop Name</label><input id="eName" value="' + esc(s.name || "") + '"></div>' +
                '<div class="field"><label>Owner WhatsApp</label><input id="ePhone" inputmode="numeric" maxlength="10" value="' + esc(digits(s.phone).slice(-10)) + '"></div>' +
                '<div class="field"><label>Area</label><input id="eArea" value="' + esc(s.deliveryArea || s.address || "") + '"></div>' +
                '<div class="grid2"><div class="field"><label>Monthly fee (₹)</label><input id="eFee" type="number" min="0" value="' + esc(s.monthlyFee || 0) + '"></div>' +
                '<div class="field"><label>Paid until</label><input id="eDue" type="date" value="' + (s.paidUntil ? new Date(s.paidUntil).toISOString().slice(0, 10) : "") + '"></div></div>' +
                '<div style="display:flex;gap:10px;"><button class="btn btn-primary" style="flex:1;" data-y>Save</button><button class="btn btn-ghost" style="flex:1;" data-n>Cancel</button></div></div>';
            o.querySelector("[data-n]").onclick = function () { o.remove(); };
            o.querySelector("[data-y]").onclick = async function () {
                const name = o.querySelector("#eName").value.trim();
                const phone = digits(o.querySelector("#ePhone").value);
                const fee = Number(o.querySelector("#eFee").value);
                const due = o.querySelector("#eDue").value;
                if (name.length < 2) { toast("Enter the shop name.", false); return; }
                if (phone.length !== 10) { toast("WhatsApp must be 10 digits.", false); return; }
                if (!(fee >= 0)) { toast("Enter a valid fee.", false); return; }
                const area = o.querySelector("#eArea").value.trim();
                const data = { name: name, phone: phone, address: area, deliveryArea: area };
                const bill = { monthlyFee: fee };
                if (due) bill.paidUntil = new Date(due + "T23:59:59").getTime();
                try {
                    await updateDoc(doc(db, "shops", s.id), data);
                    await setDoc(doc(db, "billing", s.id), bill, { merge: true });
                    o.remove(); toast("Shop updated ✅");
                }
                catch (err) { toast(err.message, false); }
            };
            document.body.appendChild(o);
        }

        // Copies the old top-level products/categories into shops/<id>/...
        async function importOld(s) {
            if (!(await confirmBox("📥", "Import old data?", "Copies products and categories from the old top-level collections into '" + s.id + "'. Existing items with the same ID are overwritten.", "Import"))) return;
            let n = 0;
            for (const name of ["products", "categories"]) {
                const snap = await getDocs(collection(db, name));
                let batch = writeBatch(db), count = 0;
                for (const d of snap.docs) {
                    const data = Object.assign({}, d.data());
                    if (name === "products") data.shopId = s.id;
                    batch.set(doc(db, "shops", s.id, name, d.id), data);
                    count++; n++;
                    if (count === 400) { await batch.commit(); batch = writeBatch(db); count = 0; }
                }
                if (count) await batch.commit();
            }
            toast("Imported " + n + " items ✅");
        }

        async function removeShop(s) {
            if (!(await confirmBox("🗑", "Delete shop?", "'" + s.id + "' and all its products, categories and orders will be deleted permanently.", "Delete forever"))) return;
            for (const name of ["products", "categories", "orders", "payments"]) {
                const snap = await getDocs(collection(db, "shops", s.id, name));
                for (const d of snap.docs) await deleteDoc(d.ref);
            }
            await deleteDoc(doc(db, "billing", s.id));
            await deleteDoc(doc(db, "shops", s.id));
            toast("Shop deleted. Also delete user " + shopEmail(s.id) + " in Firebase Console → Authentication.");
        }

        return function () { ac.abort(); unsub(); unsubBill(); unsubReq(); };
    }

    return function cleanup() {
        unsubAuth();
        if (stop) stop();
        document.body.classList.remove("sa-body");
    };
}