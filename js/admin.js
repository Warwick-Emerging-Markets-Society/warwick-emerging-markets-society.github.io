/* =========================================================================
   ADMIN PAGE — sign in, add / edit / delete reports, manage admins.
   You shouldn't need to edit this file.
   ========================================================================= */
(function () {
  "use strict";

  const store = window.ReportStore;
  const { esc, fmtDate, fmtCount, safeUrl, reportHref, loadImage } = window.Site;
  const root = document.getElementById("admin-root");
  const demo = store.mode === "demo";

  let reportsCache = null;
  let dashSort = "newest"; // or "views"
  let pendingNotice = null; // shown on the next screen that renders
  let dirty = false;
  let lastAuthKey = "";

  window.addEventListener("beforeunload", (e) => {
    if (dirty) { e.preventDefault(); e.returnValue = ""; }
  });

  /* ---------- Routing ---------- */
  store.onAuth((a) => {
    const key = `${a.user ? a.user.uid : ""}|${a.isAdmin}|${a.error || ""}`;
    if (key === lastAuthKey) return;
    lastAuthKey = key;
    route();
  });
  window.addEventListener("hashchange", route);

  function route() {
    const a = store.auth();
    if (!a.ready) return;
    dirty = false;
    window.scrollTo(0, 0);
    if (a.error) return renderMessage("error", `${esc(a.error)} Check your internet connection and the settings in <code>js/config.js</code>.`);
    if (!a.user) return renderLogin();
    if (!a.isAdmin) return renderNotAdmin(a.user);
    const h = decodeURIComponent(location.hash.slice(1));
    if (h === "new") return renderEditor(null);
    if (h.startsWith("edit-")) return renderEditor(h.slice(5));
    return renderDashboard();
  }

  /* ---------- Small helpers ---------- */
  function noticeHTML(n) {
    return n ? `<div class="notice ${n.type}" role="status">${n.html}</div>` : "";
  }
  function takeNotice() {
    const n = pendingNotice;
    pendingNotice = null;
    return noticeHTML(n);
  }
  function setStatus(el, type, html) {
    el.className = `notice ${type}`;
    el.innerHTML = html;
    el.hidden = !html;
  }
  async function getReports(force) {
    if (!reportsCache || force) reportsCache = await store.list();
    return reportsCache;
  }
  function renderMessage(type, html) {
    root.innerHTML = `<div class="panel narrow">${noticeHTML({ type, html })}</div>`;
  }

  /* ---------- Sign in ---------- */
  function renderLogin() {
    root.innerHTML = `
      <div class="panel narrow">
        <h2 class="panel-title">Admin sign in</h2>
        ${demo ? `<p class="notice info">Demo mode: sign in with any email and password to try the admin tools. Reports you add are saved only in this browser.</p>` : ""}
        <form id="login-form" class="form" novalidate>
          <div class="field">
            <label for="login-email">Email</label>
            <input id="login-email" type="email" autocomplete="username" required>
          </div>
          <div class="field">
            <label for="login-password">Password</label>
            <input id="login-password" type="password" autocomplete="current-password" required>
          </div>
          <div class="form-actions">
            <button class="btn primary" type="submit" id="login-submit">Sign in</button>
            <button type="button" class="link-btn" id="forgot">Forgot your password?</button>
          </div>
          <div id="login-status" hidden></div>
        </form>
        <p class="side-note">Admin accounts are set up by the committee. If you need access, ask an existing admin.</p>
      </div>`;

    const form = root.querySelector("#login-form");
    const email = root.querySelector("#login-email");
    const password = root.querySelector("#login-password");
    const status = root.querySelector("#login-status");
    const submit = root.querySelector("#login-submit");
    email.focus();

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!email.value.trim() || !password.value) return setStatus(status, "error", "Enter your email and password.");
      submit.disabled = true;
      submit.textContent = "Signing in…";
      setStatus(status, "", "");
      try {
        await store.signIn(email.value.trim(), password.value);
      } catch (err) {
        setStatus(status, "error", esc(store.friendlyError(err)));
        submit.disabled = false;
        submit.textContent = "Sign in";
      }
    });

    root.querySelector("#forgot").addEventListener("click", async () => {
      if (!email.value.trim()) return setStatus(status, "error", "Enter your email address above, then click “Forgot your password?” again.");
      try {
        await store.resetPassword(email.value.trim());
        setStatus(status, "success", `If ${esc(email.value.trim())} has an admin account, a password reset email is on its way.`);
      } catch (err) {
        setStatus(status, "error", esc(store.friendlyError(err)));
      }
    });
  }

  /* ---------- Signed in, but not an admin ---------- */
  function renderNotAdmin(user) {
    root.innerHTML = `
      <div class="panel narrow">
        <h2 class="panel-title">This account isn't an admin yet</h2>
        <p>You're signed in as <strong>${esc(user.email)}</strong>. To get access, send your user ID to an existing admin. They can add you under “Admins” on this page.</p>
        <div class="copy-row">
          <code id="my-uid">${esc(user.uid)}</code>
          <button type="button" class="btn" id="copy-uid">Copy ID</button>
        </div>
        <div id="copy-status" hidden></div>
        <div class="form-actions"><button type="button" class="btn" id="signout">Sign out</button></div>
      </div>`;
    root.querySelector("#copy-uid").addEventListener("click", () => copyText(user.uid, root.querySelector("#my-uid"), root.querySelector("#copy-status")));
    root.querySelector("#signout").addEventListener("click", () => store.signOut());
  }

  function copyText(text, codeEl, statusEl) {
    const fallback = () => {
      const range = document.createRange();
      range.selectNodeContents(codeEl);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      setStatus(statusEl, "info", "Selected. Press Ctrl+C (or ⌘C) to copy.");
    };
    try {
      navigator.clipboard.writeText(text).then(() => setStatus(statusEl, "success", "Copied."), fallback);
    } catch (e) {
      fallback();
    }
  }

  /* ---------- Dashboard: readership + all reports + admins ---------- */
  async function renderDashboard() {
    root.innerHTML = `
      ${takeNotice()}
      <section class="readership" id="readership" aria-labelledby="readership-title">
        <h2 class="panel-title" id="readership-title">Readership</h2>
        <p class="empty">Loading…</p>
      </section>
      <div class="dash-head">
        <h2 class="panel-title">Reports</h2>
        <div class="dash-tools">
          <div class="sort-toggle" role="group" aria-label="Sort reports">
            <button type="button" data-sort="newest" aria-pressed="${dashSort === "newest"}">Newest</button>
            <button type="button" data-sort="views" aria-pressed="${dashSort === "views"}">Most viewed</button>
          </div>
          <a class="btn primary" href="#new">+ New report</a>
        </div>
      </div>
      <div id="report-table"><p class="empty">Loading reports…</p></div>
      <section class="panel" id="admins-panel" aria-labelledby="admins-title"></section>`;

    const table = root.querySelector("#report-table");
    const readership = root.querySelector("#readership");
    let list = [];
    let stats = null;
    let statsError = false;

    try {
      [list, stats] = await Promise.all([
        getReports(true),
        store.stats().catch((e) => { console.warn("Couldn't load readership:", e); statsError = true; return null; }),
      ]);
    } catch (e) {
      console.error(e);
      readership.hidden = true;
      table.innerHTML = noticeHTML({ type: "error", html: "Couldn't load the reports. Check your internet connection and refresh the page." });
      renderAdminsPanel(root.querySelector("#admins-panel"));
      return;
    }

    const statFor = (r) => (stats && stats[r.id]) || { views: 0, pdfOpens: 0 };

    // Totals
    if (statsError) {
      readership.innerHTML = `
        <h2 class="panel-title" id="readership-title">Readership</h2>
        ${noticeHTML({ type: "error", html: "Couldn't load the view counts. If you've just updated the site, paste the latest <code>firestore.rules</code> into Firebase (README, step 2.4)." })}`;
    } else {
      const totalViews = list.reduce((n, r) => n + statFor(r).views, 0);
      const totalPdf = list.reduce((n, r) => n + statFor(r).pdfOpens, 0);
      const top = list.slice().sort((a, b) => statFor(b).views - statFor(a).views)[0];
      readership.innerHTML = `
        <h2 class="panel-title" id="readership-title">Readership</h2>
        <dl class="stats-summary">
          <div><dt>Report page views</dt><dd>${fmtCount(totalViews)}</dd></div>
          <div><dt>PDF opens</dt><dd>${fmtCount(totalPdf)}</dd></div>
          <div><dt>Most viewed</dt><dd class="stat-top">${top && statFor(top).views ? `<a href="#edit-${encodeURIComponent(top.id)}">${esc(top.title)}</a>` : "—"}</dd></div>
        </dl>
        <p class="hint">Counted each time someone opens a report page, and each time they click through to the PDF. Views by signed-in admins aren't counted. Counts started when this tracker was added.</p>`;
    }

    function drawTable() {
      root.querySelectorAll(".sort-toggle button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sort === dashSort)));
      if (!list.length) {
        table.innerHTML = `<p class="empty">No reports yet. Click “New report” to add the first one.</p>`;
        return;
      }
      const rows = list.slice();
      if (dashSort === "views") rows.sort((a, b) => statFor(b).views - statFor(a).views || statFor(b).pdfOpens - statFor(a).pdfOpens);
      table.innerHTML = `<ul class="admin-list">${rows.map((r) => {
        const st = statFor(r);
        return `
          <li class="admin-row">
            <div class="thumb small">${r.hasImage ? `<img alt="" data-image-id="${esc(r.id)}" hidden>` : `<span class="thumb-fallback">No image</span>`}</div>
            <div class="admin-row-text">
              <a class="admin-row-title" href="#edit-${encodeURIComponent(r.id)}">${esc(r.title || "Untitled report")}</a>
              <span class="meta">${esc(fmtDate(r.date)) || "No date"}${r.tags.length ? ` · ${esc(r.tags.join(", "))}` : ""}</span>
              ${stats ? `<span class="row-stats"><strong>${fmtCount(st.views)}</strong> view${st.views === 1 ? "" : "s"} · <strong>${fmtCount(st.pdfOpens)}</strong> PDF open${st.pdfOpens === 1 ? "" : "s"}</span>` : ""}
            </div>
            <div class="admin-row-actions">
              <a class="btn small" href="#edit-${encodeURIComponent(r.id)}">Edit</a>
              <a class="btn small ghost" href="${reportHref(r)}">View</a>
            </div>
          </li>`;
      }).join("")}</ul>`;
      table.querySelectorAll("img[data-image-id]").forEach((img) => {
        loadImage(img.dataset.imageId).then((src) => {
          if (src && /^data:image\//.test(src)) { img.src = src; img.hidden = false; }
        });
      });
    }

    root.querySelectorAll(".sort-toggle button").forEach((b) =>
      b.addEventListener("click", () => { dashSort = b.dataset.sort; drawTable(); }));
    drawTable();

    renderAdminsPanel(root.querySelector("#admins-panel"));
  }

  async function renderAdminsPanel(panel) {
    if (demo) {
      panel.innerHTML = `
        <h2 class="panel-title" id="admins-title">Admins</h2>
        <p class="side-note">Admin accounts start working once the site is connected to its Firebase database (see README, step 2). Until then, anyone can sign in to this demo with any email and password.</p>`;
      return;
    }
    const me = store.auth().user;
    panel.innerHTML = `
      <h2 class="panel-title" id="admins-title">Admins</h2>
      <p class="side-note">To add someone: create their login in Firebase (Authentication → Users → Add user) and send them to this page. When they sign in, they'll see their user ID. Paste it below.</p>
      <ul class="admin-people" id="admin-people"><li class="side-note">Loading…</li></ul>
      <form class="form inline-form" id="add-admin" novalidate>
        <div class="field">
          <label for="new-admin-uid">User ID</label>
          <input id="new-admin-uid" autocomplete="off" spellcheck="false">
        </div>
        <div class="field">
          <label for="new-admin-label">Name <span class="optional">(optional)</span></label>
          <input id="new-admin-label" autocomplete="off">
        </div>
        <button class="btn primary" type="submit">Add admin</button>
      </form>
      <div id="admin-status" hidden></div>`;

    const people = panel.querySelector("#admin-people");
    const status = panel.querySelector("#admin-status");

    async function loadPeople() {
      try {
        const admins = await store.listAdmins();
        people.innerHTML = admins.map((p) => `
          <li>
            <span><strong>${esc(p.label || p.email || "Admin")}</strong>${p.label && p.email ? ` <span class="muted">${esc(p.email)}</span>` : ""}${p.uid === me.uid ? ` <span class="muted">(you)</span>` : ""}
            <code class="uid">${esc(p.uid)}</code></span>
            ${p.uid === me.uid ? "" : `<button type="button" class="btn small danger" data-remove="${esc(p.uid)}">Remove</button>`}
          </li>`).join("");
        people.querySelectorAll("[data-remove]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            if (btn.dataset.armed !== "1") {
              btn.dataset.armed = "1";
              btn.textContent = "Click again to remove";
              setTimeout(() => { if (btn.isConnected) { btn.dataset.armed = ""; btn.textContent = "Remove"; } }, 4000);
              return;
            }
            try {
              await store.removeAdmin(btn.dataset.remove);
              setStatus(status, "success", "Admin removed.");
              loadPeople();
            } catch (err) {
              setStatus(status, "error", esc(store.friendlyError(err)));
            }
          });
        });
      } catch (err) {
        people.innerHTML = `<li>${noticeHTML({ type: "error", html: esc(store.friendlyError(err)) })}</li>`;
      }
    }
    loadPeople();

    panel.querySelector("#add-admin").addEventListener("submit", async (e) => {
      e.preventDefault();
      const uid = panel.querySelector("#new-admin-uid").value.trim();
      const label = panel.querySelector("#new-admin-label").value.trim();
      if (!/^[A-Za-z0-9]{10,128}$/.test(uid)) return setStatus(status, "error", "That doesn't look like a user ID. It's a long string of letters and numbers, shown to the person when they sign in.");
      try {
        await store.addAdmin(uid, label);
        panel.querySelector("#new-admin-uid").value = "";
        panel.querySelector("#new-admin-label").value = "";
        setStatus(status, "success", "Admin added. They may need to refresh the page or sign in again.");
        loadPeople();
      } catch (err) {
        setStatus(status, "error", esc(store.friendlyError(err)));
      }
    });
  }

  /* ---------- Editor: new or existing report ---------- */
  async function renderEditor(id) {
    root.innerHTML = `<p class="empty">Loading…</p>`;
    let report = null;
    let currentImage = null;
    try {
      if (id) {
        report = await store.get(id);
        if (!report) {
          pendingNotice = { type: "error", html: "That report doesn't exist any more. It may have been deleted." };
          location.hash = "";
          return;
        }
        if (report.hasImage) currentImage = await store.image(id);
      }
    } catch (e) {
      console.error(e);
      return renderMessage("error", "Couldn't load that report. Check your internet connection and refresh the page.");
    }

    let allTags = [];
    try {
      const list = await getReports(false);
      allTags = [...new Set(list.flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b));
    } catch (e) { /* suggestions are optional */ }

    const r = report || { title: "", subheading: "", summary: "", authors: "", tags: [], pdf: "", date: todayISO() };
    let tags = [...r.tags];
    let imageChange; // undefined = unchanged, null = removed, string = new image

    root.innerHTML = `
      <a class="back" href="#">← All reports</a>
      <div class="dash-head">
        <h2 class="panel-title">${report ? "Edit report" : "New report"}</h2>
        ${report ? `<a class="btn small ghost" href="${reportHref(report)}">View on site</a>` : ""}
      </div>
      ${takeNotice()}
      <form class="form editor" id="editor" novalidate>
        <div class="field">
          <label for="f-title">Title <span class="req">required</span></label>
          <input id="f-title" value="${esc(r.title)}" maxlength="200" required>
        </div>
        <div class="field">
          <label for="f-subheading">Subheading</label>
          <input id="f-subheading" value="${esc(r.subheading)}" maxlength="300">
        </div>
        <div class="field-row">
          <div class="field">
            <label for="f-date">Publication date <span class="req">required</span></label>
            <input id="f-date" type="date" value="${esc(r.date)}" required>
          </div>
          <div class="field">
            <label for="f-authors">Authors</label>
            <input id="f-authors" value="${esc(r.authors)}" maxlength="300">
          </div>
        </div>

        <div class="field">
          <label for="f-image-input">Thumbnail image</label>
          <div class="image-field">
            <div class="thumb image-preview" id="image-preview"></div>
            <div class="image-controls">
              <label class="dropzone" id="dropzone" for="f-image-input">
                <input id="f-image-input" type="file" accept="image/*">
                <strong>Choose an image</strong> or drag one here
              </label>
              <button type="button" class="btn small danger" id="remove-image" hidden>Remove image</button>
              <p class="hint">16:9 works best, e.g. 1600 × 900 exported from Canva. Large images are resized automatically.</p>
            </div>
          </div>
        </div>

        <div class="field">
          <label for="f-summary">Summary</label>
          <textarea id="f-summary" rows="7" maxlength="5000">${esc(r.summary)}</textarea>
          <p class="hint">The home page shows the first paragraph. Leave a blank line between paragraphs.</p>
        </div>

        <div class="field">
          <label for="f-tags">Tags</label>
          <div class="tag-input" id="tag-box">
            <ul class="tags" id="tag-list"></ul>
            <input id="f-tags" list="tag-suggestions" autocomplete="off" maxlength="40">
          </div>
          <datalist id="tag-suggestions">${allTags.map((t) => `<option value="${esc(t)}"></option>`).join("")}</datalist>
          <p class="hint">Type a tag and press Enter or comma. Tags appear under the subheading on the report page.</p>
        </div>

        <div class="field">
          <label for="f-pdf">Link to the PDF</label>
          <input id="f-pdf" value="${esc(r.pdf)}" inputmode="url" autocomplete="off" spellcheck="false">
          <p class="hint">A Google Drive link (shared with “Anyone with the link”) or any web link to the PDF. Leave empty to add it later.</p>
        </div>

        <div id="editor-status" hidden></div>

        <div class="form-actions spread">
          <div class="form-actions">
            <button class="btn primary" type="submit" id="save-btn">${report ? "Save changes" : "Publish report"}</button>
            <a class="btn ghost" href="#">Cancel</a>
          </div>
          ${report ? `<button type="button" class="btn danger" id="delete-btn">Delete report</button>` : ""}
        </div>
        <div class="confirm" id="delete-confirm" hidden>
          <p>Delete “${esc(r.title)}”? It will be removed from the site for everyone. This can't be undone.</p>
          <div class="form-actions">
            <button type="button" class="btn danger solid" id="delete-yes">Delete report</button>
            <button type="button" class="btn ghost" id="delete-no">Keep it</button>
          </div>
        </div>
      </form>`;

    const form = root.querySelector("#editor");
    const status = root.querySelector("#editor-status");
    form.addEventListener("input", () => { dirty = true; });

    /* Tags */
    const tagList = root.querySelector("#tag-list");
    const tagInput = root.querySelector("#f-tags");
    const tagBox = root.querySelector("#tag-box");
    function drawTags() {
      tagList.innerHTML = tags.map((t, i) => `
        <li class="tag-chip">${esc(t)}<button type="button" data-i="${i}" aria-label="Remove tag ${esc(t)}">×</button></li>`).join("");
      tagList.querySelectorAll("button").forEach((b) =>
        b.addEventListener("click", () => { tags.splice(Number(b.dataset.i), 1); dirty = true; drawTags(); tagInput.focus(); }));
    }
    function addTag(raw) {
      String(raw).split(",").forEach((part) => {
        const t = part.replace(/\s+/g, " ").trim().slice(0, 40);
        if (t && !tags.some((x) => x.toLowerCase() === t.toLowerCase()) && tags.length < 20) tags.push(t);
      });
      dirty = true;
      drawTags();
    }
    tagInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        if (tagInput.value.trim()) { addTag(tagInput.value); tagInput.value = ""; }
      } else if (e.key === "Backspace" && !tagInput.value && tags.length) {
        tags.pop();
        drawTags();
      }
    });
    tagInput.addEventListener("change", () => {
      // Picking a suggestion from the list
      if (allTags.includes(tagInput.value)) { addTag(tagInput.value); tagInput.value = ""; }
    });
    tagInput.addEventListener("blur", () => { if (tagInput.value.trim()) { addTag(tagInput.value); tagInput.value = ""; } });
    tagBox.addEventListener("click", (e) => { if (e.target === tagBox || e.target === tagList) tagInput.focus(); });
    drawTags();

    /* Image */
    const preview = root.querySelector("#image-preview");
    const fileInput = root.querySelector("#f-image-input");
    const dropzone = root.querySelector("#dropzone");
    const removeBtn = root.querySelector("#remove-image");
    function drawImage() {
      const src = imageChange === undefined ? currentImage : imageChange;
      preview.innerHTML = src ? `<img src="${esc(src)}" alt="Thumbnail preview">` : `<span class="thumb-fallback">No image yet</span>`;
      removeBtn.hidden = !src;
    }
    async function useFile(file) {
      if (!file) return;
      setStatus(status, "info", "Preparing image…");
      try {
        imageChange = await processImage(file);
        dirty = true;
        setStatus(status, "", "");
        drawImage();
      } catch (err) {
        setStatus(status, "error", esc(err.message));
      }
    }
    fileInput.addEventListener("change", () => { useFile(fileInput.files[0]); fileInput.value = ""; });
    ["dragenter", "dragover"].forEach((t) => dropzone.addEventListener(t, (e) => { e.preventDefault(); dropzone.classList.add("over"); }));
    ["dragleave", "drop"].forEach((t) => dropzone.addEventListener(t, (e) => { e.preventDefault(); dropzone.classList.remove("over"); }));
    dropzone.addEventListener("drop", (e) => useFile(e.dataTransfer.files[0]));
    removeBtn.addEventListener("click", () => { imageChange = null; dirty = true; drawImage(); });
    drawImage();

    /* Save */
    const saveBtn = root.querySelector("#save-btn");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (tagInput.value.trim()) { addTag(tagInput.value); tagInput.value = ""; }
      const data = {
        title: root.querySelector("#f-title").value,
        subheading: root.querySelector("#f-subheading").value,
        date: root.querySelector("#f-date").value,
        authors: root.querySelector("#f-authors").value,
        summary: root.querySelector("#f-summary").value,
        pdf: root.querySelector("#f-pdf").value.trim(),
        tags,
      };
      const problems = [];
      if (!data.title.trim()) problems.push("Add a title.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date)) problems.push("Add a publication date.");
      if (data.pdf && !safeUrl(data.pdf)) problems.push("The PDF link doesn't look right. It should start with https://");
      if (problems.length) {
        setStatus(status, "error", problems.map(esc).join("<br>"));
        status.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";
      setStatus(status, "", "");
      try {
        const savedId = await store.save(report ? report.id : null, data, imageChange);
        dirty = false;
        reportsCache = null;
        const link = `<a href="${reportHref({ id: savedId })}">View it on the site →</a>`;
        pendingNotice = { type: "success", html: `${report ? "Changes saved." : "Report published."} ${link}` };
        if (!report) location.hash = `edit-${encodeURIComponent(savedId)}`;
        else route();
      } catch (err) {
        console.error(err);
        setStatus(status, "error", esc(store.friendlyError(err)));
        saveBtn.disabled = false;
        saveBtn.textContent = report ? "Save changes" : "Publish report";
      }
    });

    /* Delete */
    if (report) {
      const confirmBox = root.querySelector("#delete-confirm");
      root.querySelector("#delete-btn").addEventListener("click", () => {
        confirmBox.hidden = false;
        confirmBox.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      root.querySelector("#delete-no").addEventListener("click", () => { confirmBox.hidden = true; });
      root.querySelector("#delete-yes").addEventListener("click", async (e) => {
        e.target.disabled = true;
        try {
          await store.remove(report.id);
          dirty = false;
          reportsCache = null;
          pendingNotice = { type: "success", html: `Deleted “${esc(report.title)}”.` };
          location.hash = "";
        } catch (err) {
          e.target.disabled = false;
          setStatus(status, "error", esc(store.friendlyError(err)));
        }
      });
    }

    root.querySelector("#f-title").focus();
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  // Shrink the image so it stores quickly and loads fast (max 1280px, JPEG)
  async function processImage(file) {
    if (!file.type || !file.type.startsWith("image/")) throw new Error("That file isn't an image. Use a PNG or JPG.");
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error("Couldn't read that image. Try saving it as a PNG or JPG."));
        i.src = url;
      });
      let scale = Math.min(1, 1280 / img.naturalWidth, 1280 / img.naturalHeight);
      for (let attempt = 0; attempt < 6; attempt++) {
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        for (const q of [0.85, 0.75, 0.65]) {
          const data = canvas.toDataURL("image/jpeg", q);
          if (data.length < 600000) return data;
        }
        scale *= 0.75;
      }
      throw new Error("That image is too large. Try a smaller one.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
})();
