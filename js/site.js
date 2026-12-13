/* =========================================================================
   SITE SCRIPT — top bar, footer, home, reports list, report page, contact.
   You shouldn't need to edit this file. Settings live in js/config.js.
   ========================================================================= */
(function () {
  "use strict";

  const settings = typeof SITE !== "undefined" ? SITE : {};
  const store = window.ReportStore;
  const page = document.body.dataset.page || "";

  /* ---------- Helpers (also used by admin.js) ---------- */
  const esc = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function parseDate(value) {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(value || "").trim());
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d) ? null : d;
  }
  const fmtCount = (n) => Number(n || 0).toLocaleString("en-GB");
  const fmtDate = (value) => {
    const d = parseDate(value);
    return d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
  };

  // Paragraphs: blank line = new paragraph, single line break kept
  const paragraphs = (text) =>
    String(text || "")
      .trim()
      .split(/\n\s*\n/)
      .filter(Boolean)
      .map((p) => `<p>${esc(p.trim()).replace(/\n/g, "<br>")}</p>`)
      .join("");
  const firstParagraph = (text) => String(text || "").trim().split(/\n\s*\n/)[0] || "";

  // Only allow web links and simple relative paths (e.g. reports/file.pdf)
  function safeUrl(url) {
    const u = String(url || "").trim();
    if (/^https?:\/\/\S+$/i.test(u)) return u;
    if (/^[\w\-./%]+$/.test(u) && !u.startsWith("//")) return u;
    return "";
  }
  const isDirectPdf = (url) => /\.pdf($|[?#])/i.test(url);
  function pdfEmbedUrl(url) {
    const drive = /drive\.google\.com\/file\/d\/([\w-]+)/i.exec(url);
    if (drive) return `https://drive.google.com/file/d/${drive[1]}/preview`;
    if (isDirectPdf(url)) return `${url}#view=FitH`;
    return "";
  }

  const reportHref = (r) => `report.html#${encodeURIComponent(r.id)}`;
  const editHref = (r) => `admin.html#edit-${encodeURIComponent(r.id)}`;

  // Images are stored separately; load each one once and reuse it
  const imageCache = new Map();
  function loadImage(id) {
    if (!imageCache.has(id)) imageCache.set(id, store.image(id).catch(() => null));
    return imageCache.get(id);
  }

  function thumbHTML(r, linked) {
    const inner = r.hasImage
      ? `<img alt="" data-image-id="${esc(r.id)}" hidden>`
      : `<span class="thumb-fallback">${esc(settings.name || "Report")}</span>`;
    return linked
      ? `<a class="thumb" href="${reportHref(r)}" tabindex="-1" aria-hidden="true">${inner}</a>`
      : `<div class="thumb">${inner}</div>`;
  }

  function fillImages(scope) {
    scope.querySelectorAll("img[data-image-id]").forEach((img) => {
      loadImage(img.dataset.imageId).then((src) => {
        if (src && /^data:image\//.test(src)) {
          img.src = src;
          img.hidden = false;
        } else {
          const span = document.createElement("span");
          span.className = "thumb-fallback";
          span.textContent = settings.name || "Report";
          img.replaceWith(span);
        }
      });
    });
  }

  /* ---------- Top bar ---------- */
  function renderHeader() {
    const el = document.getElementById("site-header");
    if (!el) return;
    const current = (...names) => (names.includes(page) ? ' aria-current="page"' : "");
    el.className = "site-header";
    el.innerHTML = `
      ${store.mode === "demo" ? `
      <div class="demo-strip"><div class="wrap">
        <strong>Demo mode</strong>
        <span>Not connected to a database yet, so anything added is saved only in this browser.</span>
      </div></div>` : ""}
      <div class="masthead"><div class="wrap">
        <nav class="nav" aria-label="Main">
          <a href="index.html"${current("home")}>Home</a>
          <a href="reports.html"${current("reports", "report")}>Reports</a>
          <a href="contact.html"${current("contact")}>Contact us</a>
        </nav>
        <a class="logo-link" href="index.html" aria-label="${esc(settings.name || "Home")}: home page" title="Home">
          <img src="${esc(settings.logo || "assets/logo.png")}" alt="${esc(settings.name || "")} logo">
        </a>
      </div></div>
      <div class="admin-bar" id="admin-bar" hidden></div>`;

    // Until the logo file exists, show a dashed placeholder box
    const img = el.querySelector(".logo-link img");
    const showSlot = () => {
      const slot = document.createElement("span");
      slot.className = "logo-slot";
      slot.innerHTML = "Your logo<br>here";
      img.replaceWith(slot);
    };
    img.addEventListener("error", showSlot, { once: true });
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) showSlot();

    // Admin bar appears for signed-in admins on every page
    const bar = el.querySelector("#admin-bar");
    store.onAuth((a) => {
      if (!a.user || !a.isAdmin) { bar.hidden = true; bar.innerHTML = ""; return; }
      bar.hidden = false;
      bar.innerHTML = `<div class="wrap">
        <span class="admin-who"><strong>Admin</strong> ${esc(a.user.email)}</span>
        <span class="admin-links">
          <a href="admin.html#new">+ New report</a>
          <a href="admin.html">Manage reports</a>
          <button type="button" class="link-btn" id="admin-signout">Sign out</button>
        </span></div>`;
      bar.querySelector("#admin-signout").addEventListener("click", () => store.signOut());
    });
  }

  /* ---------- Footer ---------- */
  function renderFooter() {
    const el = document.getElementById("site-footer");
    if (!el) return;
    el.className = "site-footer";
    el.innerHTML = `
      <div class="wrap footer-grid">
        <div>
          <p class="footer-name">${esc(settings.name || "")}</p>
          <p>Reports are written by students for educational purposes and are not investment advice.</p>
        </div>
        <nav aria-label="Footer">
          <ul>
            <li><a href="contact.html">Contact us</a></li>
            <li><a href="admin.html">Login</a></li>
          </ul>
        </nav>
      </div>
      <div class="footer-base"><div class="wrap">© ${new Date().getFullYear()} ${esc(settings.name || "")}</div></div>`;
  }

  /* ---------- Home: 3 latest reports ---------- */
  function renderHome() {
    const el = document.getElementById("latest-reports");
    if (!el) return;
    let reports = null;

    function render() {
      if (!reports) return;
      const isAdmin = store.auth().isAdmin;
      if (!reports.length) {
        el.innerHTML = `<div class="empty">
          <p>No reports have been published yet.</p>
          ${isAdmin ? `<a class="btn primary" href="admin.html#new">Add the first report</a>` : ""}
        </div>`;
        return;
      }
      el.innerHTML = `<div class="latest-grid">${reports.slice(0, 3).map((r) => `
        <article class="latest-card">
          ${thumbHTML(r, true)}
          <div class="meta"><time datetime="${esc(r.date)}">${esc(fmtDate(r.date))}</time></div>
          <h3 class="card-title"><a href="${reportHref(r)}">${esc(r.title)}</a></h3>
        </article>`).join("")}</div>`;
      fillImages(el);
    }

    el.innerHTML = `<p class="empty">Loading reports…</p>`;
    store.list()
      .then((list) => { reports = list; render(); })
      .catch((e) => {
        console.error(e);
        el.innerHTML = `<p class="notice error">Couldn't load the reports. Check your internet connection and refresh the page.</p>`;
      });
    store.onAuth(render);
  }

  /* ---------- Reports page: everything, newest first ---------- */
  function renderReports() {
    const listEl = document.getElementById("report-list");
    const pagerEl = document.getElementById("pager");
    const perPage = Math.max(1, Number(settings.reportsPerPage) || 8);
    let reports = null;
    let pageNo = 1;

    function render(scroll) {
      if (!reports) return;
      const isAdmin = store.auth().isAdmin;
      const pages = Math.max(1, Math.ceil(reports.length / perPage));
      pageNo = Math.min(pageNo, pages);
      const pageItems = reports.slice((pageNo - 1) * perPage, pageNo * perPage);

      if (!reports.length) {
        listEl.innerHTML = `<div class="empty">
          <p>No reports have been published yet.</p>
          ${isAdmin ? `<a class="btn primary" href="admin.html#new">Add the first report</a>` : ""}
        </div>`;
      } else {
        listEl.innerHTML = pageItems.map((r) => {
          const edit = isAdmin ? `<a class="admin-edit" href="${editHref(r)}">Edit</a>` : "";
          return `
            <article class="row">
              ${thumbHTML(r, true)}
              <div>
                <div class="meta"><time datetime="${esc(r.date)}">${esc(fmtDate(r.date))}</time>${edit}</div>
                <h2 class="card-title"><a href="${reportHref(r)}">${esc(r.title)}</a></h2>
                ${r.subheading ? `<p class="deck">${esc(r.subheading)}</p>` : ""}
                ${r.summary ? `<p class="summary">${esc(firstParagraph(r.summary))}</p>` : ""}
                <a class="more" href="${reportHref(r)}">Read the report →</a>
              </div>
            </article>`;
        }).join("");
        fillImages(listEl);
      }

      if (pages > 1) {
        pagerEl.hidden = false;
        pagerEl.innerHTML = `
          <button type="button" data-go="-1" ${pageNo === 1 ? "disabled" : ""}>← Newer</button>
          <span>Page ${pageNo} of ${pages}</span>
          <button type="button" data-go="1" ${pageNo === pages ? "disabled" : ""}>Older →</button>`;
        pagerEl.querySelectorAll("button").forEach((b) =>
          b.addEventListener("click", () => { pageNo += Number(b.dataset.go); render(true); }));
      } else {
        pagerEl.hidden = true;
        pagerEl.innerHTML = "";
      }

      if (scroll) listEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    listEl.innerHTML = `<p class="empty">Loading reports…</p>`;
    store.list()
      .then((list) => { reports = list; render(false); })
      .catch((e) => {
        console.error(e);
        listEl.innerHTML = `<p class="notice error">Couldn't load the reports. Check your internet connection and refresh the page.</p>`;
      });
    store.onAuth(() => render(false));
  }

  /* ---------- Disclosure (text lives in js/config.js) ---------- */
  function disclosureHTML(r) {
    const d = typeof DISCLOSURE !== "undefined" ? DISCLOSURE : null;
    if (!d || !Array.isArray(d.paragraphs) || !d.paragraphs.length) return "";
    const date = fmtDate(r.date) || "the publication date";
    return `
      <aside class="disclosure" aria-labelledby="disclosure-title">
        <h2 class="disclosure-title" id="disclosure-title">${esc(d.title || "Important information")}</h2>
        ${d.paragraphs.map((p) => `<p>${esc(String(p).split("{date}").join(date))}</p>`).join("")}
      </aside>`;
  }

  /* ---------- Single report page ---------- */
  function renderReport() {
    const el = document.getElementById("report");
    let allReports = null;
    const counted = new Set(); // each view / PDF open counts once per page visit
    let renderedAsAdmin = null; // whether the report on screen was drawn with admin parts

    async function show() {
      const id = decodeURIComponent(location.hash.slice(1));
      el.innerHTML = `<p class="empty">Loading report…</p>`;

      let r = null;
      try {
        r = id ? await store.get(id) : null;
      } catch (e) {
        console.error(e);
        el.innerHTML = `<a class="back" href="reports.html">← All reports</a>
          <p class="notice error">Couldn't load this report. Check your internet connection and refresh the page.</p>`;
        return;
      }

      if (!r) {
        document.title = `Report not found · ${settings.name || ""}`;
        el.innerHTML = `
          <a class="back" href="reports.html">← All reports</a>
          <header class="article-head">
            <h1 class="page-title">We couldn't find that report</h1>
            <p class="page-lede">It may have been removed. Browse all reports on the <a href="reports.html">Reports page</a>.</p>
          </header>`;
        return;
      }

      document.title = `${r.title} · ${settings.name || ""}`;
      const pdf = safeUrl(r.pdf);
      const embed = pdf ? pdfEmbedUrl(pdf) : "";
      const isAdmin = store.auth().isAdmin;
      renderedAsAdmin = isAdmin;

      el.innerHTML = `
        <a class="back" href="reports.html">← All reports</a>
        <header class="article-head">
          <div class="meta"><time datetime="${esc(r.date)}">${esc(fmtDate(r.date))}</time></div>
          <h1 class="page-title">${esc(r.title)}</h1>
          ${r.subheading ? `<p class="deck">${esc(r.subheading)}</p>` : ""}
          ${r.tags.length ? `<ul class="tags" aria-label="Tags">${r.tags.map((t) => `<li class="tag-chip">${esc(t)}</li>`).join("")}</ul>` : ""}
          ${r.authors ? `<p class="byline">By ${esc(r.authors)}</p>` : ""}
        </header>
        <figure class="hero">${thumbHTML(r, false)}</figure>
        <div class="article-body">
          <div>
            <h2 class="section-label">Summary</h2>
            <div class="summary-lg">${paragraphs(r.summary) || "<p></p>"}</div>
            <div class="actions">
              ${pdf ? `<a class="btn primary" href="${esc(pdf)}" target="_blank" rel="noopener" data-track-pdf>Read the full report</a>` : `<p class="byline">The full report will be available here soon.</p>`}
              ${pdf && isDirectPdf(pdf) ? `<a class="btn" href="${esc(pdf)}" download data-track-pdf>Download PDF</a>` : ""}
              ${isAdmin ? `<a class="btn" href="${editHref(r)}">Edit this report</a>` : ""}
            </div>
          </div>
          <dl class="details">
            <div><dt>Published</dt><dd>${esc(fmtDate(r.date)) || "—"}</dd></div>
            ${r.authors ? `<div><dt>Authors</dt><dd>${esc(r.authors)}</dd></div>` : ""}
            <div><dt>Format</dt><dd>PDF report</dd></div>
            ${isAdmin ? `<div><dt>Readership</dt><dd id="admin-stats" class="muted">Loading…</dd></div>` : ""}
          </dl>
        </div>
        ${embed ? `
        <section class="viewer" aria-label="Report preview">
          <h2 class="section-label">Preview</h2>
          <iframe src="${esc(embed)}" title="${esc(r.title)} (PDF)" loading="lazy"></iframe>
        </section>` : ""}
        ${disclosureHTML(r)}
        <section class="more-reports" id="more-reports" hidden></section>`;
      fillImages(el);

      // Readership: count this view, and clicks through to the PDF.
      // Signed-in admins aren't counted, so editing doesn't inflate the numbers.
      const track = (kind) => {
        const key = `${r.id}:${kind}`;
        if (counted.has(key)) return;
        store.authReady()
          .then((a) => {
            if (a.isAdmin || counted.has(key)) return null;
            counted.add(key);
            return store.recordView(r.id, kind);
          })
          .catch((e) => console.warn("Couldn't record readership:", e));
      };
      track("views");
      el.querySelectorAll("[data-track-pdf]").forEach((a) => {
        a.addEventListener("click", () => track("pdfOpens"));
        a.addEventListener("auxclick", (e) => { if (e.button === 1) track("pdfOpens"); });
      });

      // Admins see this report's counts in the details box
      const statsEl = el.querySelector("#admin-stats");
      if (statsEl) {
        store.stat(r.id)
          .then((st) => {
            statsEl.classList.remove("muted");
            statsEl.textContent = `${fmtCount(st.views)} view${st.views === 1 ? "" : "s"} · ${fmtCount(st.pdfOpens)} PDF open${st.pdfOpens === 1 ? "" : "s"}`;
          })
          .catch(() => { statsEl.textContent = "Couldn't load counts"; });
      }

      // More reports
      try {
        if (!allReports) allReports = await store.list();
        const others = allReports.filter((x) => x.id !== r.id).slice(0, 3);
        const more = el.querySelector("#more-reports");
        if (others.length && more) {
          more.hidden = false;
          more.innerHTML = `
            <h2 class="section-label">More reports</h2>
            <div class="more-grid">
              ${others.map((o) => `
                <article>
                  ${thumbHTML(o, true)}
                  <div class="meta"><time datetime="${esc(o.date)}">${esc(fmtDate(o.date))}</time></div>
                  <h3 class="card-title"><a href="${reportHref(o)}">${esc(o.title)}</a></h3>
                  ${o.subheading ? `<p class="deck">${esc(o.subheading)}</p>` : ""}
                </article>`).join("")}
            </div>`;
          fillImages(more);
        }
      } catch (e) { console.warn(e); }
    }

    window.addEventListener("hashchange", () => { show(); window.scrollTo(0, 0); });
    // Re-draw when sign-in state is known or changes (adds/removes admin-only parts)
    store.onAuth((a) => { if (renderedAsAdmin !== null && a.isAdmin !== renderedAsAdmin) show(); });
    show();
  }

  /* ---------- Contact page: email from settings ---------- */
  function renderContact() {
    const emailEl = document.getElementById("contact-email");
    const otherEl = document.getElementById("contact-other");
    if (!emailEl) return;

    if (settings.email) {
      emailEl.innerHTML = `
        <a class="contact-email" href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>
        <button type="button" class="btn small" id="copy-email">Copy address</button>
        <span class="hint" id="copy-status" role="status"></span>`;
      const status = emailEl.querySelector("#copy-status");
      emailEl.querySelector("#copy-email").addEventListener("click", () => {
        try {
          navigator.clipboard.writeText(settings.email).then(
            () => { status.textContent = "Copied."; },
            () => { status.textContent = "Select the address above to copy it."; }
          );
        } catch (e) {
          status.textContent = "Select the address above to copy it.";
        }
      });
    }

    const other = [];
    if (settings.instagram) other.push(`<li><a href="${esc(settings.instagram)}" target="_blank" rel="noopener">Instagram</a></li>`);
    if (settings.linkedin) other.push(`<li><a href="${esc(settings.linkedin)}" target="_blank" rel="noopener">LinkedIn</a></li>`);
    if (otherEl && other.length) {
      otherEl.hidden = false;
      otherEl.querySelector("ul").innerHTML = other.join("");
    }
  }

  window.Site = { esc, fmtDate, fmtCount, parseDate, safeUrl, reportHref, loadImage, settings };

  renderHeader();
  renderFooter();
  if (page === "home") renderHome();
  if (page === "reports") renderReports();
  if (page === "report") renderReport();
  if (page === "contact") renderContact();
})();
