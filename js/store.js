/* =========================================================================
   DATA — where reports and admin logins are stored.
   - Connected (FIREBASE_CONFIG filled in): reports live in Firebase and
     everyone sees them; only admins can add, edit or delete.
   - Demo mode (FIREBASE_CONFIG empty): reports are saved only in the
     current browser, and any email + password signs you in.
   You shouldn't need to edit this file.
   ========================================================================= */
(function () {
  "use strict";

  const FIREBASE_VERSION = "10.14.1";
  const cfg = typeof FIREBASE_CONFIG !== "undefined" ? FIREBASE_CONFIG : {};
  const connected = Boolean(cfg && cfg.apiKey && cfg.projectId);
  const FIELDS = ["title", "subheading", "summary", "authors", "date", "tags", "pdf"];

  /* ---------- Shared auth state ---------- */
  let authState = { ready: false, user: null, isAdmin: false };
  const listeners = new Set();
  function setAuth(next) {
    authState = { ...next, ready: true };
    listeners.forEach((fn) => { try { fn(authState); } catch (e) { console.error(e); } });
  }

  /* ---------- Helpers ---------- */
  const toMillis = (v) => (v && typeof v.toMillis === "function" ? v.toMillis() : typeof v === "number" ? v : 0);

  function normalise(id, d) {
    d = d || {};
    return {
      id,
      title: String(d.title || ""),
      subheading: String(d.subheading || ""),
      summary: String(d.summary || ""),
      authors: String(d.authors || ""),
      date: String(d.date || ""),
      tags: Array.isArray(d.tags) ? d.tags.map(String).filter(Boolean) : [],
      pdf: String(d.pdf || ""),
      hasImage: Boolean(d.hasImage),
      createdAt: toMillis(d.createdAt),
      updatedAt: toMillis(d.updatedAt),
    };
  }

  function clean(data) {
    const out = {};
    FIELDS.forEach((k) => {
      if (k === "tags") out.tags = Array.isArray(data.tags) ? data.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20) : [];
      else out[k] = String(data[k] ?? "").trim();
    });
    return out;
  }

  // Readership counters: page views and PDF opens per report
  const STAT_KINDS = ["views", "pdfOpens"];
  const normaliseStats = (d) => ({ views: Number((d || {}).views) || 0, pdfOpens: Number((d || {}).pdfOpens) || 0 });

  // Newest date first; same date → most recently created first
  const sortReports = (list) =>
    list.sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createdAt - a.createdAt);

  function friendlyError(e) {
    const code = (e && e.code) || "";
    const map = {
      "auth/invalid-credential": "That email and password don't match an account.",
      "auth/wrong-password": "That email and password don't match an account.",
      "auth/user-not-found": "That email and password don't match an account.",
      "auth/invalid-email": "That doesn't look like a valid email address.",
      "auth/missing-password": "Enter your password.",
      "auth/too-many-requests": "Too many attempts. Wait a few minutes, or reset your password.",
      "auth/network-request-failed": "Couldn't reach the server. Check your internet connection and try again.",
      "auth/unauthorized-domain": "This web address isn't allowed to sign in yet. Add it in Firebase under Authentication → Settings → Authorized domains.",
      "permission-denied": "Your account doesn't have admin access, so the change wasn't saved.",
      "unavailable": "Couldn't reach the database. Check your internet connection and try again.",
      "invalid-argument": "The report is too large to save. Try a smaller image.",
    };
    if (map[code]) return map[code];
    if (e && /exceeds the maximum allowed size/i.test(e.message || "")) return map["invalid-argument"];
    return (e && e.message) || "Something went wrong. Please try again.";
  }

  /* ======================================================================
     Firebase backend
     ====================================================================== */
  function firebaseBackend() {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/`;
    const ready = (async () => {
      const [appM, fs, au] = await Promise.all([
        import(base + "firebase-app.js"),
        import(base + "firebase-firestore.js"),
        import(base + "firebase-auth.js"),
      ]);
      const app = appM.initializeApp(cfg);
      const db = fs.getFirestore(app);
      const auth = au.getAuth(app);

      au.onAuthStateChanged(auth, async (user) => {
        if (!user) return setAuth({ user: null, isAdmin: false });
        let isAdmin = false;
        try {
          const snap = await fs.getDoc(fs.doc(db, "admins", user.uid));
          isAdmin = snap.exists();
          // Keep the admin's email on their admin record so the admin list is readable
          if (isAdmin && snap.data().email !== user.email) {
            fs.setDoc(snap.ref, { email: user.email }, { merge: true }).catch(() => {});
          }
        } catch (e) {
          console.warn("Couldn't check admin access:", e);
        }
        setAuth({ user: { uid: user.uid, email: user.email || "" }, isAdmin });
      });

      return { fs, au, db, auth };
    })();

    ready.catch((e) => {
      console.error("Couldn't connect to Firebase:", e);
      setAuth({ user: null, isAdmin: false, error: "Couldn't connect to the database." });
    });

    return {
      mode: "firebase",
      ready,
      async list() {
        const { fs, db } = await ready;
        const snap = await fs.getDocs(fs.collection(db, "reports"));
        return sortReports(snap.docs.map((d) => normalise(d.id, d.data())));
      },
      async get(id) {
        const { fs, db } = await ready;
        const snap = await fs.getDoc(fs.doc(db, "reports", id));
        return snap.exists() ? normalise(snap.id, snap.data()) : null;
      },
      async image(id) {
        const { fs, db } = await ready;
        const snap = await fs.getDoc(fs.doc(db, "reportImages", id));
        return snap.exists() ? snap.data().data || null : null;
      },
      // image: undefined = leave as is, null = remove, string = new image (data URL)
      async save(id, data, image) {
        const { fs, db } = await ready;
        const ref = id ? fs.doc(db, "reports", id) : fs.doc(fs.collection(db, "reports"));
        const payload = { ...clean(data), updatedAt: fs.serverTimestamp() };
        if (!id) payload.createdAt = fs.serverTimestamp();
        const batch = fs.writeBatch(db);
        const imgRef = fs.doc(db, "reportImages", ref.id);
        if (image === null) { batch.delete(imgRef); payload.hasImage = false; }
        else if (typeof image === "string") { batch.set(imgRef, { data: image }); payload.hasImage = true; }
        batch.set(ref, payload, { merge: true });
        await batch.commit();
        return ref.id;
      },
      async remove(id) {
        const { fs, db } = await ready;
        const batch = fs.writeBatch(db);
        batch.delete(fs.doc(db, "reportImages", id));
        batch.delete(fs.doc(db, "reportStats", id));
        batch.delete(fs.doc(db, "reports", id));
        await batch.commit();
      },
      // Adds 1 to a report's page views or PDF opens (anyone can do this)
      async recordView(id, kind) {
        if (!STAT_KINDS.includes(kind)) return;
        const { fs, db } = await ready;
        await fs.setDoc(fs.doc(db, "reportStats", id), { [kind]: fs.increment(1) }, { merge: true });
      },
      // Counts for every report, keyed by report id (admins only)
      async stats() {
        const { fs, db } = await ready;
        const snap = await fs.getDocs(fs.collection(db, "reportStats"));
        const out = {};
        snap.docs.forEach((d) => { out[d.id] = normaliseStats(d.data()); });
        return out;
      },
      async stat(id) {
        const { fs, db } = await ready;
        const snap = await fs.getDoc(fs.doc(db, "reportStats", id));
        return normaliseStats(snap.exists() ? snap.data() : null);
      },
      async signIn(email, password) {
        const { au, auth } = await ready;
        await au.signInWithEmailAndPassword(auth, email, password);
      },
      async signOut() {
        const { au, auth } = await ready;
        await au.signOut(auth);
      },
      async resetPassword(email) {
        const { au, auth } = await ready;
        await au.sendPasswordResetEmail(auth, email);
      },
      async listAdmins() {
        const { fs, db } = await ready;
        const snap = await fs.getDocs(fs.collection(db, "admins"));
        return snap.docs.map((d) => ({ uid: d.id, email: d.data().email || "", label: d.data().label || "" }));
      },
      async addAdmin(uid, label) {
        const { fs, db } = await ready;
        await fs.setDoc(fs.doc(db, "admins", uid), { label: label || "", addedAt: fs.serverTimestamp() }, { merge: true });
      },
      async removeAdmin(uid) {
        const { fs, db } = await ready;
        await fs.deleteDoc(fs.doc(db, "admins", uid));
      },
    };
  }

  /* ======================================================================
     Demo backend (this browser only)
     ====================================================================== */
  function demoBackend() {
    const KEY_REPORTS = "emsite-demo-reports";
    const KEY_IMAGES = "emsite-demo-images";
    const KEY_SESSION = "emsite-demo-session";
    const KEY_STATS = "emsite-demo-stats";
    const memory = {};

    function read(key, fallback) {
      try {
        const v = localStorage.getItem(key);
        return v ? JSON.parse(v) : fallback;
      } catch (e) {
        return key in memory ? memory[key] : fallback;
      }
    }
    function write(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (e) {
        if (e && (e.name === "QuotaExceededError" || e.code === 22)) {
          throw new Error("Demo storage in this browser is full. Delete a report or use a smaller image.");
        }
        memory[key] = value; // storage blocked: keep for this visit only
      }
    }
    function forget(key) {
      try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
      delete memory[key];
    }
    const newId = () => {
      const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
      return Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => chars[b % chars.length]).join("");
    };

    setTimeout(() => {
      const s = read(KEY_SESSION, null);
      setAuth(s ? { user: s, isAdmin: true } : { user: null, isAdmin: false });
    }, 0);

    return {
      mode: "demo",
      ready: Promise.resolve(),
      async list() {
        const all = read(KEY_REPORTS, {});
        return sortReports(Object.entries(all).map(([id, d]) => normalise(id, d)));
      },
      async get(id) {
        const all = read(KEY_REPORTS, {});
        return all[id] ? normalise(id, all[id]) : null;
      },
      async image(id) {
        return read(KEY_IMAGES, {})[id] || null;
      },
      async save(id, data, image) {
        const all = read(KEY_REPORTS, {});
        const images = read(KEY_IMAGES, {});
        const rid = id || newId();
        const now = Date.now();
        const next = { ...(all[rid] || { createdAt: now }), ...clean(data), updatedAt: now };
        if (image === null) { delete images[rid]; next.hasImage = false; }
        else if (typeof image === "string") { images[rid] = image; next.hasImage = true; }
        all[rid] = next;
        write(KEY_IMAGES, images);
        write(KEY_REPORTS, all);
        return rid;
      },
      async remove(id) {
        const all = read(KEY_REPORTS, {});
        const images = read(KEY_IMAGES, {});
        const stats = read(KEY_STATS, {});
        delete all[id];
        delete images[id];
        delete stats[id];
        write(KEY_IMAGES, images);
        write(KEY_STATS, stats);
        write(KEY_REPORTS, all);
      },
      async recordView(id, kind) {
        if (!STAT_KINDS.includes(kind) || !read(KEY_REPORTS, {})[id]) return;
        const stats = read(KEY_STATS, {});
        const cur = normaliseStats(stats[id]);
        cur[kind] += 1;
        stats[id] = cur;
        write(KEY_STATS, stats);
      },
      async stats() {
        const stats = read(KEY_STATS, {});
        const out = {};
        Object.keys(stats).forEach((id) => { out[id] = normaliseStats(stats[id]); });
        return out;
      },
      async stat(id) {
        return normaliseStats(read(KEY_STATS, {})[id]);
      },
      async signIn(email, password) {
        if (!email || !password) throw new Error("Enter an email and a password.");
        const user = { uid: "demo-admin", email };
        write(KEY_SESSION, user);
        setAuth({ user, isAdmin: true });
      },
      async signOut() {
        forget(KEY_SESSION);
        setAuth({ user: null, isAdmin: false });
      },
      async resetPassword() {
        throw new Error("Password reset works once the site is connected to Firebase.");
      },
      async listAdmins() { return []; },
      async addAdmin() { throw new Error("Admin accounts work once the site is connected to Firebase."); },
      async removeAdmin() { throw new Error("Admin accounts work once the site is connected to Firebase."); },
    };
  }

  const backend = connected ? firebaseBackend() : demoBackend();
  backend.onAuth = (fn) => {
    listeners.add(fn);
    if (authState.ready) fn(authState);
    return () => listeners.delete(fn);
  };
  backend.auth = () => authState;
  // Resolves once we know whether the visitor is a signed-in admin
  backend.authReady = () =>
    new Promise((resolve) => {
      if (authState.ready) return resolve(authState);
      const off = backend.onAuth((a) => { off(); resolve(a); });
    });
  backend.friendlyError = friendlyError;
  window.ReportStore = backend;
})();
