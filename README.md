# Warwick Emerging Markets Society — reports website

A simple website for publishing the society's reports. Admins sign in on the
site itself to add, edit and delete reports: no code editing needed once it's
set up.

Reports and admin logins are stored in **Firebase** (Google's free database
service). Until you connect it, the site runs in **demo mode**: you can sign in
with any email and password to try everything, but reports are saved only in
your own browser.

## What's in the folder

```
index.html        Home: what WEMS is + the 3 latest reports
reports.html      Every report, newest first
report.html       One page that shows any single report
contact.html      Contact us (shows the society email)
admin.html        Admin sign-in, report editor, admin list
js/config.js      ← Society details + Firebase connection (the only file you edit)
js/store.js       Talks to the database (no need to touch)
js/site.js        Builds the pages (no need to touch)
js/admin.js       Admin tools (no need to touch)
css/style.css     Colours, fonts, layout (society palette at the top)
firestore.rules   Security rules to paste into Firebase
assets/           Put your logo here (logo.png)
```

## 1. Logo

The WEMS logo is already in place as `assets/logo.png`. It appears in the
top-right corner of every page and always links back to the home page.
`assets/favicon.png` and `assets/apple-touch-icon.png` are the small globe
icons shown on browser tabs and phone home screens. To change the logo, replace
`assets/logo.png` with a new PNG of the same name (a transparent background
works best).

## 2. Connect the database (one-off, about 15 minutes)

Use a Google account the society controls, so the site can be handed over
between committees.

1. Go to <https://console.firebase.google.com> → **Create a project**. Name it
   (e.g. `warwick-em-society`). You can switch Google Analytics off.
2. **Sign-in**: in the left menu open *Security → Authentication* → *Get started* →
   *Sign-in method* → **Email/Password** → enable it → *Save*.
3. **Database**: *Databases & Storage → Firestore* → *Create database*
   (choose *Standard edition* if asked). Pick a
   location near you (e.g. `europe-west2 (London)`; this can't be changed later)
   and start in **production mode**.
4. **Security rules**: still in Firestore, open the *Rules* tab, delete what's
   there, paste in everything from `firestore.rules`, then click **Publish**.
   These rules let anyone read reports but only admins change them.
   **Whenever `firestore.rules` changes in a site update, paste and publish it
   again**, or the new features (like the readership tracker) won't save.
5. **Connect the site**: click the gear icon → *Project settings* → under
   *Your apps* click the web icon `</>` → give it a nickname → *Register app*
   (no need for Firebase Hosting). Copy the values from the `firebaseConfig`
   it shows into `FIREBASE_CONFIG` in `js/config.js`.

The site uses only Authentication and Firestore (images are resized and stored
in the database), so it runs on Firebase's free Spark plan. No card needed.

## 3. Create the first admin

1. In Firebase: *Security → Authentication → Users → Add user*. Enter the email and a
   password.
2. Copy that user's **User UID** from the list.
3. Go to *Databases & Storage → Firestore → Data → Start collection*. Collection ID:
   `admins`. Document ID: paste the UID. Add a field `label` (string) with the
   person's name. *Save*.
4. Open `admin.html` on the site and sign in.

**Adding more admins later** (no Firebase data editing needed): create their
login in *Authentication → Users → Add user* and send them to the site's admin
page. When they sign in, they're shown their user ID. They send it to you, and
you paste it into the **Admins** section at the bottom of the admin page.

Forgotten passwords can be reset from the sign-in page.

## 4. Put it online (free)

**GitHub Pages**
1. Create a GitHub account and a new public repository.
2. *Add file → Upload files* and drag in everything inside this folder (so
   `index.html` sits at the top level). Commit.
3. *Settings → Pages* → *Deploy from a branch* → branch `main`, folder `/ (root)`
   → *Save*. After a minute the site is live at
   `https://<username>.github.io/<repository>/`.

**Netlify** is an alternative: sign up and drag this folder onto *Netlify Drop*.

**Then, in Firebase:** *Security → Authentication → Settings → Authorized domains → Add
domain* and add your site's address (e.g. `<username>.github.io`). Sign-in is
blocked on any address not on that list.

## Publishing a report

1. Sign in using **Login** in the footer of every page.
2. Click **+ New report** and fill in:
   - **Title** and **subheading**
   - **Publication date**: reports are always listed newest first
   - **Authors** (optional)
   - **Thumbnail image**: 16:9 works best, e.g. 1600 × 900 from Canva
   - **Summary**: the Reports list shows the first paragraph; the report page shows it all
   - **Tags**: type and press Enter. They appear under the subheading on the report page
   - **Link to the PDF** (see below)
3. Click **Publish report**. It's live straight away.

To change or remove a report, use the **Edit** buttons that appear next to each
report when you're signed in, or *Manage reports* in the admin bar.

**Getting a PDF link from Canva:** download the design as a PDF (*Share →
Download → PDF Standard*), upload it to the society's Google Drive, set sharing
to *Anyone with the link*, and paste the link. Drive links also show a preview
on the report page. You can also upload PDFs into a `reports` folder in the
GitHub repository and use a link like `reports/india-bonds-oct-2026.pdf`.
Files uploaded through the GitHub website must be under 25 MB.

## Readership tracker

Sign in and open **Manage reports**. The *Readership* box shows total report
page views, total PDF opens and the most-viewed report. Each report in the list
shows its own counts, and **Most viewed** sorts the list by views. Admins also
see a report's counts in the details box on its page.

- A **view** is counted each time someone opens a report's page.
- A **PDF open** is counted when they click *Read the full report* or
  *Download PDF* (once per visit).
- Refreshing the page counts again, so treat the numbers as views, not unique
  readers.
- Views by signed-in admins aren't counted.
- No cookies are used and nothing about the reader is stored, just the counts.
- Deleting a report deletes its counts.

## Changing the name, contact details or colours

- **Name, email, Instagram, LinkedIn, reports per page**: the `SITE` settings
  at the top of `js/config.js`. The email appears on the Contact us page and in
  the footer.
- **Disclosure** ("Important information" at the end of every report page): the
  `DISCLOSURE` section of `js/config.js`. `{date}` is filled in with each
  report's publication date.
- **Home page introduction**: edit the paragraph and the four topics in
  `index.html` (only change the words between the tags).
- **Colours**: the first block of `css/style.css`. Pages are white; the top bar
  is dark blue so the light-blue logo stands out. Light blue is only used on the
  dark bars, because it's unreadable on white.
