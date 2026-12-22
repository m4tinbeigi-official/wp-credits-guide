import { initializeApp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAGn-1DK27ehaDhGwxjSeeIOiEYHlWGjLg",
  appId: "1:1085834713310:web:2db96d1951049505c90a4f",
  authDomain: "formidable-ethos-13x0l.firebaseapp.com",
  messagingSenderId: "1085834713310",
  projectId: "formidable-ethos-13x0l",
  projectNumber: "1085834713310",
  storageBucket: "formidable-ethos-13x0l.firebasestorage.app",
  firestoreDatabaseId: "wp-credits-db"
};

const ADMIN_EMAIL = "tshert.top@gmail.com";

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app, FIREBASE_CONFIG.firestoreDatabaseId);

const OperationType = {
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write"
};

function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u ? u.uid : null,
      email: u ? u.email : null,
      emailVerified: u ? u.emailVerified : null,
      isAnonymous: u ? u.isAnonymous : null,
      providerInfo: u && u.providerData ? u.providerData.map((p) => ({ providerId: p.providerId, email: p.email })) : []
    }
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function isFirebaseAdmin(user) {
  return Boolean(user && user.email === ADMIN_EMAIL && user.emailVerified);
}

async function signInWithGoogle() {
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === "127.0.0.1") {
    standaloneUrl.hostname = "localhost";
    window.location.replace(standaloneUrl.toString());
    return null;
  }
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  await ensureUserDoc(result.user);
  return result.user;
}

async function signOutFirebase() {
  await signOut(auth);
}

async function ensureUserDoc(user) {
  if (!user) return null;
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload = {
        uid: user.uid,
        displayName: (user.displayName || user.email || "Student").slice(0, 120),
        photoURL: user.photoURL || "",
        role: isFirebaseAdmin(user) ? "admin" : "student",
        track: "150",
        unlockedStage: isFirebaseAdmin(user) ? 4 : 1,
        pendingStage: 0,
        requestNote: "",
        hoursLogged: 0,
        readModules: {},
        checks: {},
        hours: {},
        updatedAt: serverTimestamp()
      };
      await setDoc(ref, payload);
      return payload;
    }
    return snap.data();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

async function getUserProfile(uid) {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, "users", uid));
    return snap.exists() ? snap.data() : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

async function updateOwnProfile(uid, fields) {
  const path = `users/${uid}`;
  try {
    const safe = Object.assign({}, fields, { updatedAt: serverTimestamp() });
    await updateDoc(doc(db, "users", uid), safe);
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

async function adminListUsers() {
  const path = "users";
  try {
    const snap = await getDocs(collection(db, "users"));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function adminUpdateUserStage(targetUid, unlockedStage) {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, "users", targetUid), {
      unlockedStage: Math.max(1, Math.min(4, Number(unlockedStage) || 1)),
      pendingStage: 0,
      updatedAt: serverTimestamp()
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

async function listModules() {
  const path = "modules";
  try {
    const snap = await getDocs(collection(db, "modules"));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function saveModule(mod) {
  const path = `modules/${mod.id}`;
  try {
    const payload = {
      id: mod.id,
      stage: Number(mod.stage) || 1,
      order: Number(mod.order) || 1,
      readMinutes: Number(mod.readMinutes) || 5,
      title: mod.title || { en: "Untitled" },
      summary: mod.summary || { en: "" },
      body: mod.body || { en: "" },
      resources: Array.isArray(mod.resources) ? mod.resources.slice(0, 20) : [],
      updatedAt: serverTimestamp()
    };
    await setDoc(doc(db, "modules", mod.id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function deleteModuleById(moduleId) {
  const path = `modules/${moduleId}`;
  try {
    await deleteDoc(doc(db, "modules", moduleId));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function seedDefaultModulesIfEmpty(defaultModules) {
  if (!isFirebaseAdmin(auth.currentUser)) return [];
  const existing = await listModules();
  if (existing.length > 0) return existing;
  for (const mod of defaultModules || []) {
    await saveModule(mod);
  }
  return listModules();
}

function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

function subscribeOwnProfile(uid, onData, onErr) {
  return onSnapshot(
    doc(db, "users", uid),
    (snap) => onData(snap.exists() ? snap.data() : null),
    (err) => {
      if (onErr) onErr(err);
      else handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
  );
}

function subscribeAllUsers(onData, onErr) {
  return onSnapshot(
    collection(db, "users"),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => {
      if (onErr) onErr(err);
      else handleFirestoreError(err, OperationType.LIST, "users");
    }
  );
}

window.WP_CREDITS_FIREBASE = {
  config: FIREBASE_CONFIG,
  adminEmail: ADMIN_EMAIL,
  auth,
  db,
  isFirebaseAdmin,
  signInWithGoogle,
  signOutFirebase,
  ensureUserDoc,
  getUserProfile,
  updateOwnProfile,
  adminListUsers,
  adminUpdateUserStage,
  listModules,
  saveModule,
  deleteModuleById,
  seedDefaultModulesIfEmpty,
  subscribeAuth,
  subscribeOwnProfile,
  subscribeAllUsers,
  handleFirestoreError
};

window.dispatchEvent(new CustomEvent("wpcredits:firebase-ready"));

// Wire Firebase Google Sign-In & Firestore Admin/User UI seamlessly
function initFirebaseUiBridge() {
  const googleBtn = document.getElementById("firebase-google-login-btn");
  const authModal = document.getElementById("auth-modal");
  const loginBtn = document.getElementById("open-login-btn");
  const badge = document.getElementById("user-badge");
  const avatar = document.getElementById("user-avatar");
  const nameEl = document.getElementById("user-name");
  const adminChip = document.getElementById("admin-chip");
  const guestBanner = document.getElementById("guest-banner");
  const navAdmin = document.getElementById("nav-admin-link");
  const adminSection = document.getElementById("admin-panel");
  const tokenNotice = document.getElementById("admin-token-notice");
  const logoutBtn = document.getElementById("logout-btn");
  const adminTbody = document.getElementById("admin-students-tbody");
  const stageSummary = document.getElementById("student-stage-summary");

  let unsubOwn = null;
  let unsubAll = null;

  if (googleBtn) {
    googleBtn.addEventListener("click", async () => {
      try {
        googleBtn.disabled = true;
        await signInWithGoogle();
        authModal?.classList.add("hidden");
      } catch (err) {
        const errEl = document.getElementById("auth-error-user");
        if (errEl) {
          errEl.textContent = err && err.message ? err.message : "Google Sign-In failed.";
        }
      } finally {
        googleBtn.disabled = false;
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      if (auth.currentUser) {
        signOutFirebase().catch(() => {});
      }
    });
  }

  function renderFirestoreAdminTable(users) {
    if (!adminTbody) return;
    adminTbody.innerHTML = "";
    users
      .slice()
      .sort((a, b) => (a.displayName || "").localeCompare(b.displayName || ""))
      .forEach((u) => {
        const tr = document.createElement("tr");
        const stageVal = Math.max(1, Math.min(4, Number(u.unlockedStage) || 1));
        const pendingVal = Number(u.pendingStage) || 0;

        tr.innerHTML = `
          <td>
            <div class="admin-user-cell">
              <img src="${u.photoURL || "https://github.com/ghost.png?size=56"}" alt="" />
              <div>
                <strong>${(u.displayName || "Student").replace(/[<>&]/g, "")}</strong>
                ${u.role === "admin" ? '<span class="chip chip-admin">Admin</span>' : ""}
                ${pendingVal > 0 ? `<span class="chip chip-warning">Req: Stage ${pendingVal}</span>` : ""}
              </div>
            </div>
          </td>
          <td>${u.track === "50" ? "50h" : "150h+"}</td>
          <td><span class="chip">Stage ${stageVal} / 4</span></td>
          <td>${Number(u.hoursLogged) || 0}h</td>
          <td><div class="admin-action-btns"></div></td>
        `;

        const actions = tr.querySelector(".admin-action-btns");
        const unlockBtn = document.createElement("button");
        unlockBtn.type = "button";
        unlockBtn.className = "btn btn-primary btn-sm";
        unlockBtn.textContent = "Unlock Next";
        unlockBtn.disabled = stageVal >= 4;
        unlockBtn.addEventListener("click", async () => {
          try {
            await adminUpdateUserStage(u.uid || u.id, stageVal + 1);
            const fb = document.getElementById("admin-feedback");
            if (fb) {
              fb.classList.remove("error");
              fb.textContent = `Updated ${u.displayName} to Stage ${stageVal + 1} in Firestore!`;
            }
          } catch (err) {
            const fb = document.getElementById("admin-feedback");
            if (fb) {
              fb.classList.add("error");
              fb.textContent = err.message;
            }
          }
        });

        const backBtn = document.createElement("button");
        backBtn.type = "button";
        backBtn.className = "btn btn-secondary btn-sm";
        backBtn.textContent = "Step Back";
        backBtn.disabled = stageVal <= 1;
        backBtn.addEventListener("click", async () => {
          try {
            await adminUpdateUserStage(u.uid || u.id, stageVal - 1);
          } catch (err) {
            console.error(err);
          }
        });

        actions.appendChild(unlockBtn);
        actions.appendChild(backBtn);
        adminTbody.appendChild(tr);
      });
  }

  subscribeAuth(async (user) => {
    if (unsubOwn) {
      unsubOwn();
      unsubOwn = null;
    }
    if (unsubAll) {
      unsubAll();
      unsubAll = null;
    }
    if (!user) return;

    try {
      await ensureUserDoc(user);
    } catch (err) {
      console.error("Failed to ensure Firestore user doc:", err);
    }

    const admin = isFirebaseAdmin(user);
    if (loginBtn) loginBtn.classList.add("hidden");
    if (badge) badge.classList.remove("hidden");
    if (guestBanner) guestBanner.classList.add("hidden");
    if (avatar) {
      avatar.src = user.photoURL || "https://github.com/ghost.png?size=64";
      avatar.alt = user.displayName || user.email || "User";
    }
    if (nameEl) nameEl.textContent = user.displayName || user.email || "User";

    if (admin) {
      adminChip?.classList.remove("hidden");
      navAdmin?.classList.remove("hidden");
      adminSection?.classList.remove("hidden");
      tokenNotice?.classList.add("hidden");

      // Seed default modules into Firestore once if empty
      fetch("./data/content.json")
        .then((r) => (r.ok ? r.json() : { modules: [] }))
        .then((json) => seedDefaultModulesIfEmpty(json.modules || []))
        .catch(() => {});

      unsubAll = subscribeAllUsers((users) => {
        renderFirestoreAdminTable(users);
      });
    }

    unsubOwn = subscribeOwnProfile(user.uid, (profile) => {
      if (!profile || !stageSummary) return;
      const st = Math.max(1, Math.min(4, Number(profile.unlockedStage) || 1));
      stageSummary.textContent = `Firestore Stage ${st} / 4`;
    });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initFirebaseUiBridge);
} else {
  initFirebaseUiBridge();
}
