// Firebase setup shared by every page of the app.
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

export const firebaseConfig = {
    apiKey: "AIzaSyBNzmn50gpDY6ww3oAGnNnhs_cqGKmVhCk",
    authDomain: "chiragstationary-ba728.firebaseapp.com",
    projectId: "chiragstationary-ba728",
    storageBucket: "chiragstationary-ba728.firebasestorage.app",
    messagingSenderId: "647593953948",
    appId: "1:647593953948:web:b121ee278cd880e306bb59"
};

export const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

// The platform owner's Firebase Auth user id. Must match firestore.rules.
export const SUPER_UID = "cT4IMpOvHSOEP4nRphJei3gGitd2";

// Shop owners log in with "Shop ID + PIN". Behind the scenes the Shop ID is
// turned into a fake email so Firebase Auth can handle the password safely.
export const EMAIL_SUFFIX = "@shops.localshops.app";
export const shopEmail = function (shopId) { return shopId + EMAIL_SUFFIX; };
export function shopIdFromEmail(email) {
    return email && email.endsWith(EMAIL_SUFFIX) ? email.slice(0, -EMAIL_SUFFIX.length) : null;
}