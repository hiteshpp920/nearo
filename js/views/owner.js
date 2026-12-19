// Shop owner: login (Shop ID + PIN) and dashboard.
import { db, auth, SUPER_UID, shopEmail, shopIdFromEmail } from "../firebase.js";
import {
    signInWithEmailAndPassword, signOut, onAuthStateChanged,
    updatePassword, reauthenticateWithCredential, EmailAuthProvider
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
    doc, getDoc, collection, onSnapshot, addDoc, setDoc, updateDoc, deleteDoc, query, orderBy, limit
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { esc, normId, digits, waNumber, setLogo, toast, confirmBox, fileToDataUrl, fmtDate, $, $$ } from "../util.js";

const DEFAULT_CATS = [
    { id: "art_supplies", emoji: "🎨", name: "Art Supplies" },
    { id: "exam_essentials", emoji: "📚", name: "Exam Essentials" },
    { id: "toys", emoji: "🧸", name: "Toys" },
    { id: "stationery", emoji: "✏️", name: "Stationery" },
    { id: "other", emoji: "📦", name: "Other" }
];

export function mount(view) {
    document.title = "Shop Owner — Nearo";
    let stopDash = null;

    const unsubAuth = onAuthStateChanged(auth, async function (user) {
        if (stopDash) { stopDash(); stopDash = null; }
        if (!user) { showLogin(); return; }
        if (user.uid === SUPER_UID) { showSuperNotice(); return; }

        const shopId = shopIdFromEmail(user.email);
        try {
            const snap = shopId ? await getDoc(doc(db, "shops", shopId)) : null;
            if (!snap || !snap.exists() || snap.data().ownerUid !== user.uid) {
                await signOut(auth);
                showLogin("This login is not linked to any shop. Please contact support.");
                return;
            }
            stopDash = startDashboard(shopId, user);
        } catch (e) {
            console.error(e);
            showLogin("Could not open your dashboard. Please check your internet and try again.");
        }
    });

    // ───────────── login ─────────────
    function showLogin(message) {
        view.innerHTML =
            '<div class="login-page"><div class="login-card">' +
                '<div style="font-size:44px;">🔐</div>' +
                '<h1 class="login-title">Shop Owner Login</h1>' +
                '<p class="login-sub">Manage your products and orders</p>' +
                '<div class="login-form">' +
                    '<label>Shop ID</label><input type="text" id="oId" autocapitalize="none" placeholder="e.g. ram_grocery">' +
                    '<label>PIN (6 digits)</label>' +
                    '<input type="password" id="oPin" inputmode="numeric" maxlength="6" placeholder="••••••">' +
                    '<button type="button" class="btn btn-ghost" id="oShow" style="margin-top:6px;padding:6px 14px;font-size:13px;">Show</button>' +
                    '<div class="msg-err" id="oErr">' + esc(message || "") + '</div>' +
                    '<button class="login-btn" id="oBtn" style="margin-top:8px;">Login →</button>' +
                '</div>' +
                '<p style="margin-top:14px;"><a class="hint" href="#/">← Back to shops</a></p>' +
            '</div></div>';
        const err = $("#oErr", view), btn = $("#oBtn", view);

        async function go() {
            const id = normId($("#oId", view).value);
            const pin = $("#oPin", view).value;
            if (!id) { err.textContent = "Please enter your Shop ID."; return; }
            if (!/^\d{6}$/.test(pin)) { err.textContent = "PIN must be exactly 6 digits."; return; }
            err.textContent = ""; btn.disabled = true; btn.textContent = "Logging in…";
            try {
                await signInWithEmailAndPassword(auth, shopEmail(id), pin);
                // onAuthStateChanged opens the dashboard.
            } catch (e) {
                btn.disabled = false; btn.textContent = "Login →";
                const code = e && e.code;
                if (code === "auth/too-many-requests") err.textContent = "Too many attempts. Please wait a few minutes and try again.";
                else if (code === "auth/network-request-failed") err.textContent = "No internet connection.";
                else err.textContent = "Wrong Shop ID or PIN.";
            }
        }
        $("#oShow", view).addEventListener("click", function () {
            const p = $("#oPin", view), show = p.type === "password";
            p.type = show ? "text" : "password";
            this.textContent = show ? "Hide" : "Show";
        });
        btn.addEventListener("click", go);
        view.querySelector(".login-form").addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
    }

    function showSuperNotice() {
        view.innerHTML = '<div class="view-error"><div style="font-size:44px;">🛡️</div><h2>You are logged in as Super Admin</h2>' +
            '<p>Log out first to use a shop owner account in this browser.</p>' +
            '<a class="btn btn-primary" href="#/super">Open Super Admin</a> ' +
            '<button class="btn btn-ghost" id="saOut">Logout</button></div>';
        $("#saOut", view).addEventListener("click", function () { signOut(auth); });
    }

    // ───────────── dashboard ─────────────
    function startDashboard(shopId, user) {
        let shop = { id: shopId };
        let billing = {};   // billing/{shopId}: readable only by this shop's owner and the platform owner
        let cats = [], products = [], orders = [];
        let editing = null;
        let seeded = false;
        const unsubs = [];
        const ac = new AbortController();   // removes this dashboard's listeners on logout
        view._settingsFilled = false;

        view.innerHTML =
            '<div class="header-section">' +
                '<img id="dLogo" class="logo" alt="" style="visibility:hidden;width:36px;height:36px;object-fit:contain;border-radius:6px;">' +
                '<span id="dTitle" style="font-weight:700;">Admin</span>' +
                '<div style="margin-left:auto;display:flex;gap:10px;align-items:center;">' +
                    '<a class="header-link" href="#/s/' + esc(shopId) + '">🏠 My Shop</a>' +
                    '<button class="header-logout-btn" data-act="logout">Logout</button></div>' +
            '</div>' +
            '<div class="page">' +
                '<div id="dBadge"></div>' +
                '<div class="admin-stats">' +
                    '<div class="stat-card"><div class="stat-num" id="stP">0</div><div class="stat-label">Products</div></div>' +
                    '<div class="stat-card"><div class="stat-num" id="stC">0</div><div class="stat-label">Categories</div></div>' +
                    '<div class="stat-card"><div class="stat-num" id="stO">0</div><div class="stat-label">New Orders</div></div>' +
                '</div>' +

                '<div class="card"><h2>🔑 Change PIN</h2>' +
                    '<div class="grid2">' +
                        '<div class="field"><label>Current PIN</label><input type="password" id="pinOld" inputmode="numeric" maxlength="6"></div>' +
                        '<div class="field"><label>New PIN (6 digits)</label><input type="password" id="pinNew" inputmode="numeric" maxlength="6"></div>' +
                    '</div>' +
                    '<button type="button" class="btn btn-ghost" data-act="togglepin" style="margin-right:8px;">Show</button>' +
                    '<button class="btn btn-ghost" data-act="changepin">Update PIN</button>' +
                '</div>' +

                '<div class="card"><h2>🧾 Orders</h2><div id="ordersBox"><p class="hint">Loading…</p></div></div>' +

                '<div class="card"><h2>⚙️ Shop Settings</h2>' +
                    '<div class="field"><label>Shop Name *</label><input type="text" id="sName" maxlength="60"></div>' +
                    '<div class="field"><label>WhatsApp Number for orders * (10 digits)</label><input type="tel" id="sPhone" maxlength="10" inputmode="numeric" placeholder="9876543210"></div>' +
                    '<div class="field"><label>Address</label><input type="text" id="sAddr" maxlength="120"></div>' +
                    '<div class="field"><label>Delivery Area</label><input type="text" id="sArea" maxlength="80" placeholder="e.g. Malwani MHADA"></div>' +
                    '<div class="field"><label>Banner Title</label><input type="text" id="sHero" maxlength="80"></div>' +
                    '<div class="grid2">' +
                        '<div class="field"><label>Free delivery above (₹)</label><input type="number" id="sFree" min="0"></div>' +
                        '<div class="field"><label>Delivery charge (₹)</label><input type="number" id="sChg" min="0"></div>' +
                    '</div>' +
                    '<div class="field"><label>Shop Logo</label><input type="file" id="sLogoFile" accept="image/*">' +
                        '<img id="sLogoPrev" alt="" style="width:64px;height:64px;object-fit:contain;border-radius:10px;border:1.5px solid #e5e7eb;margin-top:8px;"></div>' +
                    '<button class="btn btn-primary" style="width:100%;" data-act="savesettings">💾 Save Settings</button>' +
                '</div>' +

                '<div class="card"><h2>🗂 Categories</h2>' +
                    '<div style="display:flex;gap:10px;margin-bottom:12px;">' +
                        '<input type="text" id="cEmoji" placeholder="🙂" maxlength="4" style="width:70px;padding:10px;border:1.5px solid #d1d5db;border-radius:10px;font-size:16px;text-align:center;">' +
                        '<input type="text" id="cName" placeholder="Category name" maxlength="40" style="flex:1;padding:10px 12px;border:1.5px solid #d1d5db;border-radius:10px;font-size:14px;">' +
                        '<button class="btn btn-primary" data-act="addcat">+ Add</button></div>' +
                    '<div id="catBox" class="chip-row"></div>' +
                '</div>' +

                '<div class="card"><h2>➕ Add Product</h2><div id="addForm"></div></div>' +

                '<div class="card"><h2>📦 All Products</h2><div id="prodBox"><p class="hint">Loading…</p></div></div>' +

            '</div>';

        $("#addForm", view).innerHTML = productForm("add", cats);

        // ----- live data -----
        unsubs.push(onSnapshot(doc(db, "shops", shopId), function (snap) {
            if (!snap.exists()) return;
            shop = Object.assign({ id: shopId }, snap.data());
            drawShop();
        }, function (e) { console.error(e); }));

        unsubs.push(onSnapshot(doc(db, "billing", shopId), function (snap) {
            billing = snap.exists() ? snap.data() : {};
            drawShop();
        }, function (e) { console.error(e); }));

        unsubs.push(onSnapshot(collection(db, "shops", shopId, "categories"), function (snap) {
            cats = [];
            snap.forEach(function (d) { cats.push(Object.assign({ id: d.id }, d.data())); });
            if (!cats.length && !seeded) {
                seeded = true;
                DEFAULT_CATS.forEach(function (c) {
                    setDoc(doc(db, "shops", shopId, "categories", c.id), { emoji: c.emoji, name: c.name }).catch(function () { });
                });
            }
            drawCats();
        }, function (e) { console.error(e); }));

        unsubs.push(onSnapshot(collection(db, "shops", shopId, "products"), function (snap) {
            products = [];
            snap.forEach(function (d) { products.push(Object.assign({ fid: d.id }, d.data())); });
            products.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
            drawProducts();
        }, function (e) { console.error(e); $("#prodBox", view).innerHTML = '<p class="msg-err">Could not load products.</p>'; }));

        unsubs.push(onSnapshot(query(collection(db, "shops", shopId, "orders"), orderBy("createdAt", "desc"), limit(50)), function (snap) {
            orders = [];
            snap.forEach(function (d) { orders.push(Object.assign({ id: d.id }, d.data())); });
            drawOrders();
        }, function (e) { console.error(e); $("#ordersBox", view).innerHTML = '<p class="msg-err">Could not load orders.</p>'; }));

        // ----- drawing -----
        function drawShop() {
            $("#dTitle", view).textContent = (shop.name || shopId) + " — Admin";
            setLogo($("#dLogo", view), shop);
            document.title = "Admin — " + (shop.name || shopId);
            const paid = billing.paidUntil || 0;
            const due = paid && paid < Date.now();
            $("#dBadge", view).innerHTML = '<div class="pill ' + (due ? "pill-warn" : "pill-ok") + '">🏪 ' + esc(shop.name || shopId) +
                (paid ? ' · Plan active until ' + esc(fmtDate(paid)) : "") + (due ? " · Payment overdue" : "") + '</div>';
            // Do not overwrite what the owner is typing.
            if (!view._settingsFilled) {
                view._settingsFilled = true;
                $("#sName", view).value = shop.name || "";
                $("#sPhone", view).value = digits(shop.phone).slice(-10);
                $("#sAddr", view).value = shop.address || "";
                $("#sArea", view).value = shop.deliveryArea || "";
                $("#sHero", view).value = shop.heroTitle || "";
                $("#sFree", view).value = shop.freeDeliveryAbove !== undefined ? shop.freeDeliveryAbove : 100;
                $("#sChg", view).value = shop.deliveryCharge !== undefined ? shop.deliveryCharge : 10;
            }
            setLogo($("#sLogoPrev", view), shop);
        }

        function drawCats() {
            $("#stC", view).textContent = cats.length;
            $("#catBox", view).innerHTML = cats.map(function (c) {
                return '<span class="chip">' + esc(c.emoji) + " " + esc(c.name) +
                    ' <button data-act="delcat" data-id="' + esc(c.id) + '" title="Delete">✕</button></span>';
            }).join("") || '<p class="hint">No categories yet.</p>';
            ["add", "edit"].forEach(function (p) {
                const sel = $("#" + p + "Cat", view);
                if (!sel) return;
                const cur = sel.value;
                sel.innerHTML = cats.map(function (c) { return '<option value="' + esc(c.name) + '">' + esc(c.emoji) + " " + esc(c.name) + '</option>'; }).join("");
                if (cur) sel.value = cur;
            });
        }

        function drawProducts() {
            $("#stP", view).textContent = products.length;
            const box = $("#prodBox", view);
            if (!products.length) { box.innerHTML = '<p class="hint" style="text-align:center;padding:20px;">No products yet. Add your first product above!</p>'; return; }
            box.innerHTML = '<div class="admin-product-grid">' + products.map(function (p) {
                const save = (p.origPrice || 0) - (p.price || 0);
                return '<div class="admin-product-card">' +
                    '<img class="admin-product-img" src="' + esc(p.image || (p.images && p.images[0]) || "") + '" alt="" onerror="this.style.opacity=0.2">' +
                    '<div class="admin-product-info"><div class="admin-product-name">' + esc(p.name) + '</div>' +
                    '<div class="hint">' + esc(p.category || "") + '</div>' +
                    '<div class="price-box" style="align-items:flex-start;">' +
                        (save > 0 ? '<span class="orig-price">₹' + esc(p.origPrice) + '</span>' : '') +
                        '<span class="our-price">₹' + esc(p.price) + '</span></div>' +
                    '<span class="' + (p.stock === false ? "stock-out" : "stock-in") + '">' + (p.stock === false ? "❌ Out of Stock" : "✅ In Stock") + '</span></div>' +
                    '<div class="admin-product-actions">' +
                        '<button class="admin-edit-btn" data-act="editprod" data-id="' + esc(p.fid) + '">✏️</button>' +
                        '<button class="admin-delete-btn" data-act="delprod" data-id="' + esc(p.fid) + '">🗑</button>' +
                        '<button class="admin-stock-btn" data-act="stock" data-id="' + esc(p.fid) + '">' + (p.stock === false ? "✅ Back" : "❌ OOS") + '</button>' +
                    '</div></div>';
            }).join("") + '</div>';
        }

        function drawOrders() {
            const fresh = orders.filter(function (o) { return o.status === "Placed"; }).length;
            $("#stO", view).textContent = fresh;
            const box = $("#ordersBox", view);
            if (!orders.length) { box.innerHTML = '<p class="hint" style="text-align:center;padding:16px;">No orders yet. New orders appear here live.</p>'; return; }
            box.innerHTML = orders.map(function (o) {
                const when = o.createdAt && o.createdAt.toDate ? o.createdAt.toDate().toLocaleString("en-IN") : "";
                const items = Object.keys(o.items || {}).map(function (n) {
                    return '<div class="order-item-row"><span>' + esc(n) + '</span><span>x ' + esc(o.items[n].qty) + '</span><span>₹' + esc(o.items[n].price * o.items[n].qty) + '</span></div>';
                }).join("");
                const st = o.status || "Placed";
                return '<div class="order-card-full"><div class="order-card-top"><div><div class="order-num">' + esc(o.customerName) + '</div>' +
                    '<div class="order-date-txt">📅 ' + esc(when) + '</div></div>' +
                    '<span class="order-badge ' + (st === "Cancelled" ? "badge-cancelled" : "") + '">' + esc(st) + '</span></div>' +
                    '<div class="hint" style="margin-bottom:8px;">📞 <a href="tel:' + esc(o.phone) + '">' + esc(o.phone) + '</a><br>📍 ' + esc(o.address) + '</div>' +
                    '<div class="order-items-list">' + items + '</div>' +
                    '<div class="order-card-bottom"><div class="order-totals"><span>Delivery: ' + (o.delivery > 0 ? "₹" + esc(o.delivery) : "FREE") +
                    '</span><span class="order-total-bold">Total: ₹' + esc(o.total) + '</span></div><div class="order-payment">💳 ' + esc(o.payment) + '</div></div>' +
                    '<div class="order-action-btns">' +
                        ["Confirmed", "Delivered", "Cancelled"].map(function (s) {
                            return '<button class="btn btn-sm ' + (st === s ? "btn-primary" : "btn-ghost") + '" data-act="ostatus" data-id="' + esc(o.id) + '" data-s="' + s + '">' + s + '</button>';
                        }).join("") + '</div></div>';
            }).join("");
        }

        // ----- events -----
        view.addEventListener("change", function (e) {
            if (e.target.classList.contains("slot-file")) previewSlot(e.target);
            if (e.target.id === "sLogoFile") previewLogo(e.target);
            if (e.target.id === "addCat") toggleOther(view, "add");
        }, { signal: ac.signal });

        view.addEventListener("click", async function (e) {
            const t = e.target.closest("[data-act]");
            if (!t) return;
            const act = t.dataset.act;
            try {
                if (act === "logout") { await signOut(auth); }
                else if (act === "savesettings") { await saveSettings(); }
                else if (act === "togglepin") {
                    const show = $("#pinOld", view).type === "password";
                    $("#pinOld", view).type = show ? "text" : "password";
                    $("#pinNew", view).type = show ? "text" : "password";
                    t.textContent = show ? "Hide" : "Show";
                }
                else if (act === "addcat") { await addCategory(); }
                else if (act === "delcat") {
                    if (await confirmBox("🗑", "Delete Category?", "The category will be removed. Products in it stay, but lose their emoji.", "Delete")) {
                        await deleteDoc(doc(db, "shops", shopId, "categories", t.dataset.id));
                        toast("Category deleted.");
                    }
                }
                else if (act === "addprod") { await addProduct(t); }
                else if (act === "editprod") { openEdit(t.dataset.id); }
                else if (act === "delprod") {
                    if (await confirmBox("🗑", "Delete Product?", "This will be permanently deleted.", "Delete")) {
                        await deleteDoc(doc(db, "shops", shopId, "products", t.dataset.id));
                        toast("Product deleted.");
                    }
                }
                else if (act === "stock") {
                    const p = products.find(function (x) { return x.fid === t.dataset.id; });
                    if (p) { await updateDoc(doc(db, "shops", shopId, "products", p.fid), { stock: p.stock === false }); toast("Stock updated."); }
                }
                else if (act === "ostatus") {
                    await updateDoc(doc(db, "shops", shopId, "orders", t.dataset.id), { status: t.dataset.s });
                    toast("Order marked " + t.dataset.s + ".");
                }
                else if (act === "changepin") { await changePin(); }
            } catch (err) {
                console.error(err);
                toast(friendly(err), false);
            }
        }, { signal: ac.signal });

        function friendly(err) {
            if (err && err.code === "permission-denied") return "Not allowed. Please log in again.";
            if (err && err.code === "unavailable") return "No internet connection.";
            return (err && err.message) ? err.message : "Something went wrong.";
        }

        // ----- actions -----
        let logoData = null;
        async function previewLogo(input) {
            const f = input.files && input.files[0];
            if (!f) return;
            try {
                logoData = await fileToDataUrl(f, 256, 0.9, "image/png");
                $("#sLogoPrev", view).src = logoData;
            } catch (err) { toast(err.message, false); input.value = ""; }
        }

        async function saveSettings() {
            const name = $("#sName", view).value.trim();
            const phone = digits($("#sPhone", view).value);
            const free = Number($("#sFree", view).value);
            const chg = Number($("#sChg", view).value);
            if (name.length < 2) { toast("Please enter the shop name.", false); return; }
            if (phone.length !== 10 || !waNumber(phone)) { toast("Enter a valid 10-digit WhatsApp number.", false); return; }
            if (!(free >= 0) || !(chg >= 0)) { toast("Delivery amounts must be 0 or more.", false); return; }
            const data = {
                name: name, phone: phone,
                address: $("#sAddr", view).value.trim(),
                deliveryArea: $("#sArea", view).value.trim(),
                heroTitle: $("#sHero", view).value.trim() || ("Welcome to " + name),
                freeDeliveryAbove: free, deliveryCharge: chg
            };
            if (logoData) data.logo = logoData;
            await updateDoc(doc(db, "shops", shopId), data);
            logoData = null;
            toast("Settings saved ✅");
        }

        async function addCategory() {
            const emoji = $("#cEmoji", view).value.trim() || "📦";
            const name = $("#cName", view).value.trim();
            if (!name) { toast("Please enter a category name.", false); return; }
            if (cats.some(function (c) { return c.name.toLowerCase() === name.toLowerCase(); })) { toast("This category already exists.", false); return; }
            await setDoc(doc(db, "shops", shopId, "categories", normId(name) + "_" + Date.now().toString(36)), { emoji: emoji, name: name });
            $("#cEmoji", view).value = ""; $("#cName", view).value = "";
            toast("Category added ✅");
        }

        function readNumbers(prefix) {
            const price = Math.round(Number($("#" + prefix + "Price", view).value));
            const orig = Math.round(Number($("#" + prefix + "Orig", view).value));
            return { price: price, orig: orig };
        }

        function validateProduct(prefix, name, n) {
            if (name.length < 2) return "Please enter the product name.";
            if (!(n.price > 0) || !(n.orig > 0)) return "Please enter both prices.";
            if (n.orig < n.price) return "Original price cannot be lower than our price.";
            if (!$("#" + prefix + "Cat", view).value) return "Please choose a category (add one first).";
            return "";
        }

        async function addProduct(btn) {
            const name = $("#addName", view).value.trim();
            const n = readNumbers("add");
            const problem = validateProduct("add", name, n);
            if (problem) { toast(problem, false); return; }
            btn.disabled = true; btn.textContent = "⏳ Adding…";
            try {
                const images = await collectImages($("#addForm", view), []);
                if (!images.length) throw new Error("Please add at least one product image.");
                await addDoc(collection(db, "shops", shopId, "products"), {
                    name: name, category: catValue(view, "add"), price: n.price, origPrice: n.orig,
                    image: images[0], images: images, desc: $("#addDesc", view).value.trim(),
                    stock: $("#addStock", view).value === "true", shopId: shopId, createdAt: Date.now()
                });
                $("#addForm", view).innerHTML = productForm("add", cats);
                drawCats();
                toast("Product added ✅");
            } finally {
                const b = $('[data-act="addprod"]', view);
                if (b) { b.disabled = false; b.textContent = "➕ Add Product"; }
            }
        }

        function openEdit(id) {
            const p = products.find(function (x) { return x.fid === id; });
            if (!p) return;
            editing = p;
            const o = document.createElement("div");
            o.className = "modal-overlay";
            o.id = "editOv";
            o.innerHTML = '<div class="modal-box"><h3 style="color:#1e3a8a;margin-bottom:14px;">✏️ Edit Product</h3><div id="editForm">' +
                productForm("edit", cats, p) + '</div>' +
                '<div style="display:flex;gap:10px;margin-top:6px;"><button class="btn btn-primary" style="flex:1;" id="editSave">Save Changes</button>' +
                '<button class="btn btn-ghost" style="flex:1;" id="editCancel">Cancel</button></div></div>';
            document.body.appendChild(o);
            const sel = $("#editCat", o);
            sel.innerHTML = cats.map(function (c) { return '<option value="' + esc(c.name) + '">' + esc(c.emoji) + " " + esc(c.name) + '</option>'; }).join("");
            if (cats.some(function (c) { return c.name === p.category; })) sel.value = p.category;
            else if (p.category && cats.some(function (c) { return isOther(c.name); })) {
                // A custom product type typed earlier: show it under "Other".
                sel.value = cats.find(function (c) { return isOther(c.name); }).name;
                $("#editCatOther", o).value = p.category;
            }
            toggleOther(o, "edit");
            o.addEventListener("change", function (e) {
                if (e.target.classList.contains("slot-file")) previewSlot(e.target);
                if (e.target.id === "editCat") toggleOther(o, "edit");
            });
            $("#editCancel", o).onclick = function () { o.remove(); editing = null; };
            $("#editSave", o).onclick = async function () {
                const btn = this;
                const name = $("#editName", o).value.trim();
                const price = Math.round(Number($("#editPrice", o).value));
                const orig = Math.round(Number($("#editOrig", o).value));
                if (name.length < 2) { toast("Please enter the product name.", false); return; }
                if (!(price > 0) || !(orig > 0) || orig < price) { toast("Check the prices (original must be ≥ our price).", false); return; }
                btn.disabled = true; btn.textContent = "Saving…";
                try {
                    const existing = (Array.isArray(p.images) && p.images.length ? p.images : [p.image]).filter(Boolean);
                    const images = await collectImages(o, existing);
                    if (!images.length) throw new Error("Please keep at least one image.");
                    await updateDoc(doc(db, "shops", shopId, "products", p.fid), {
                        name: name, category: catValue(o, "edit"), price: price, origPrice: orig,
                        desc: $("#editDesc", o).value.trim(), image: images[0], images: images,
                        stock: $("#editStock", o).value === "true"
                    });
                    o.remove(); editing = null;
                    toast("Product updated ✅");
                } catch (err) {
                    console.error(err); toast(friendly(err), false);
                    btn.disabled = false; btn.textContent = "Save Changes";
                }
            };
        }

        async function changePin() {
            const oldPin = $("#pinOld", view).value, newPin = $("#pinNew", view).value;
            if (!/^\d{6}$/.test(oldPin) || !/^\d{6}$/.test(newPin)) { toast("Both PINs must be exactly 6 digits.", false); return; }
            if (oldPin === newPin) { toast("New PIN must be different.", false); return; }
            try {
                await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, oldPin));
                await updatePassword(user, newPin);
                $("#pinOld", view).value = ""; $("#pinNew", view).value = "";
                toast("PIN updated ✅");
            } catch (err) {
                if (err.code === "auth/invalid-credential" || err.code === "auth/wrong-password") toast("Current PIN is wrong.", false);
                else throw err;
            }
        }

        drawCats();
        return function stop() {
            ac.abort();
            unsubs.forEach(function (u) { try { u(); } catch (e) { /* ignore */ } });
            const ov = document.getElementById("editOv"); if (ov) ov.remove();
        };
    }

    return function cleanup() {
        unsubAuth();
        if (stopDash) stopDash();
    };
}

// ───────────── product form pieces ─────────────
function isOther(name) { return String(name).trim().toLowerCase() === "other"; }

// Show the free-text box only when the "Other" category is selected.
function toggleOther(root, prefix) {
    const sel = root.querySelector("#" + prefix + "Cat");
    const box = root.querySelector("#" + prefix + "CatOther");
    if (sel && box) box.hidden = !isOther(sel.value);
}

// Category to save: the typed text when "Other" is selected, else the chosen category.
function catValue(root, prefix) {
    const sel = root.querySelector("#" + prefix + "Cat");
    const box = root.querySelector("#" + prefix + "CatOther");
    const custom = box ? box.value.trim() : "";
    return sel && isOther(sel.value) && custom ? custom : sel.value;
}

function slotHtml(i, label) {
    return '<div class="img-slot" data-slot="' + i + '"><label>' + label + '</label>' +
        '<input type="file" class="slot-file" accept="image/*">' +
        '<input type="text" class="slot-url" placeholder="or paste an image URL">' +
        '<img class="slot-prev" alt="" hidden></div>';
}

function productForm(prefix, cats, p) {
    p = p || {};
    const imgs = Array.isArray(p.images) && p.images.length ? p.images : (p.image ? [p.image] : []);
    const html =
        '<div class="field"><label>Product Name *</label><input type="text" id="' + prefix + 'Name" maxlength="80" value="' + esc(p.name || "") + '"></div>' +
        '<div class="field"><label>Category *</label><select id="' + prefix + 'Cat">' +
            cats.map(function (c) { return '<option value="' + esc(c.name) + '">' + esc(c.emoji) + " " + esc(c.name) + '</option>'; }).join("") + '</select>' +
            '<input type="text" id="' + prefix + 'CatOther" maxlength="30" placeholder="Type the product type (e.g. Notebook)" hidden style="margin-top:8px;">' +
        '</div>' +
        '<div class="grid2">' +
            '<div class="field"><label>Our Price (₹) *</label><input type="number" id="' + prefix + 'Price" min="1" value="' + esc(p.price || "") + '"></div>' +
            '<div class="field"><label>Original Price (₹) *</label><input type="number" id="' + prefix + 'Orig" min="1" value="' + esc(p.origPrice || "") + '"></div>' +
        '</div>' +
        '<div class="field"><label>Description</label><textarea id="' + prefix + 'Desc" rows="2" maxlength="200">' + esc(p.desc || "") + '</textarea></div>' +
        '<div class="field"><label>Images (up to 3) *</label>' + slotHtml(0, "Image 1 (main)") + slotHtml(1, "Image 2 (optional)") + slotHtml(2, "Image 3 (optional)") +
            (imgs.length ? '<p class="hint">Leave the image fields empty to keep the current images.</p>' : '') + '</div>' +
        '<div class="field"><label>Stock</label><select id="' + prefix + 'Stock">' +
            '<option value="true"' + (p.stock === false ? "" : " selected") + '>✅ In Stock</option>' +
            '<option value="false"' + (p.stock === false ? " selected" : "") + '>❌ Out of Stock</option></select></div>' +
        (prefix === "add" ? '<button class="btn btn-primary" style="width:100%;" data-act="addprod">➕ Add Product</button>' : '');
    return html;
}

function previewSlot(input) {
    const f = input.files && input.files[0];
    const slot = input.closest(".img-slot");
    const prev = slot.querySelector(".slot-prev");
    if (!f) { prev.hidden = true; return; }
    const r = new FileReader();
    r.onload = function (e) { prev.src = e.target.result; prev.hidden = false; };
    r.readAsDataURL(f);
}

// Returns the final list of images. For each slot: new file > pasted URL > existing image.
// New photos are resized for sharp viewing; if the total is too big for one Firestore
// document (1 MB), they are re-compressed a bit more automatically.
async function collectImages(root, existing) {
    const slots = $$(".img-slot", root);
    const attempts = [[1100, 0.85], [950, 0.75], [800, 0.68], [650, 0.6]];
    for (let a = 0; a < attempts.length; a++) {
        const out = [];
        for (let i = 0; i < slots.length; i++) {
            const file = slots[i].querySelector(".slot-file").files[0];
            const url = slots[i].querySelector(".slot-url").value.trim();
            if (file) out.push(await fileToDataUrl(file, attempts[a][0], attempts[a][1]));
            else if (url) {
                if (!/^https?:\/\//i.test(url)) throw new Error("Image URL must start with http:// or https://");
                out.push(url);
            } else if (existing[i]) out.push(existing[i]);
        }
        if (out.join("").length <= 900000) return out;
    }
    throw new Error("Images are too large. Please use fewer or smaller photos.");
}