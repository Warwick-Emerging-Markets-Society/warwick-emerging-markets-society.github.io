/* =========================================================================
   SITE SETTINGS
   The only file you need to edit by hand. Reports themselves are added,
   edited and deleted on the website once you sign in as an admin.
   ========================================================================= */

/* ---------- 1. Society details ---------- */
const SITE = {
  name: "Warwick Emerging Markets Society",

  // Your logo. Save the image into the "assets" folder with this exact name.
  // PNG with a transparent background works best. If you use a different
  // file type or name, change this line to match (e.g. "assets/logo.svg").
  logo: "assets/logo.png",

  // Contact details shown on the Contact us page.
  // Leave any of these as "" to hide it.
  email: "warwickemergingmarkets@gmail.com",
  instagram: "https://www.instagram.com/warwickemergingmarkets/",
  linkedin: "https://www.linkedin.com/company/warwick-emerging-markets-forum/",

  // How many reports to show on each page of the Reports list.
  reportsPerPage: 8,
};

/* ---------- 2. Disclosure ----------
   Shown at the end of every report page under the heading below.
   Each line in quotes is one paragraph. {date} is replaced automatically
   with that report's publication date.
   ------------------------------------------------------------------------- */
const DISCLOSURE = {
  title: "Important information",
  paragraphs: [
    "This report was produced by student members of the Warwick Emerging Markets Society (WEMS) for educational purposes only. The views expressed are those of the authors and do not represent the views of the University of Warwick or Warwick Students’ Union. WEMS is not authorised or regulated by the Financial Conduct Authority. Nothing in this report is investment advice, a personal recommendation, or an offer to buy or sell any security, currency or other financial instrument.",
    "The analysis reflects the authors’ opinions based on information available as of {date} and may change without notice. Data is drawn from the third-party sources cited; no guarantee is given as to its accuracy or completeness.",
    "Investing involves risk, including loss of capital. Emerging market investments carry additional currency, political, liquidity and regulatory risks. Past performance is not a guide to future returns. Readers should do their own research and consult an FCA-authorised adviser before making any investment decision. WEMS and the authors accept no liability for any loss arising from use of this report.",
  ],
};

/* ---------- 3. Database connection (Firebase) ----------
   Paste the settings from your Firebase project here (README, step 2).
   Until you do, the site runs in DEMO MODE: you can sign in with any email
   and password to try the admin tools, but anything you add is saved only
   in your own browser and nobody else can see it.
   ------------------------------------------------------------------------- */
const FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: "",
};
