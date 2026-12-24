# ADR 013: Limited offline: the service worker and the phone-side store

- **Status:** Accepted; for changes made in another tab, superseded by [ADR 005](005-student-sign-in.md)
- **Date:** 2026-12-04; only the practice page's static files kept from 2026-12-13; the home page's address offline and installing Darsi added on 2026-12-23; a downloaded update used at the next opening from 2026-12-24

## Context

Students practise on phones whose connection drops. Once the practice app has been opened with a connection, it must open again without one, and no answer may be lost. Signing in, the teacher pages and the very first opening still need a connection.

Several constraints shape how:

- **The build:** Next.js 16 builds with Turbopack, and Darsi uses `cacheComponents`. Serwist, the maintained successor of `next-pwa`, has two Next.js integrations. Its webpack plugin needs `next build --webpack`. Its Turbopack package serves the worker from a route handler, and its maintainer says it doesn't handle `cacheComponents`, recommending "configurator mode" instead ([serwist/serwist#360](https://github.com/serwist/serwist/issues/360)).
- **Navigation:** moving from one Next.js page to another fetches the new page's server data, which fails offline.
- **Pages that must stay fresh:** the sign-in and teacher pages depend on who is signed in, so they must always come from the server, never from a copy on the phone.
- **Storage:** browsers may clear a site's IndexedDB when the phone runs low on space, unless the site has persistent storage.

## Decision

- **Serwist builds the service worker after `next build` (configurator mode).**
  - `pnpm build` runs `next build`, then `serwist build serwist.config.ts`, which bundles `client/service-worker/sw.ts` into `public/sw.js` (git-ignored) with the list of files to precache, read from the finished build.
  - The worker is type-checked with its own `tsconfig.json`, because a worker has different globals from a page.
- **Only the practice app is cached.**
  - This worker is registered with the scope `/practice`, so it never controls the sign-in or teacher pages.
  - It precaches only the `/practice` page, the static files the page loads (JavaScript, CSS and fonts), the web app manifest and the icons, and serves those from the phone.
  - The static files and icons are found by file patterns. The page and the manifest are listed by URL, with the build ID as their version, because where Next.js writes generated pages depends on the build: on Vercel, its build adapter uses another folder layout, where a file pattern would quietly find nothing.
  - Of the static files, only the page's are kept (`scripts/offline/practice-files.ts`). They're read from the lists Next.js writes for each page, which stay in place with Vercel's adapter: the runtime shared by every page (`page/build-manifest.json`), the page's own JavaScript and CSS, with its layouts and its error and not-found screens (`page_client-reference-manifest.js`), and the fonts its CSS names. The polyfills are left out, because every browser Next.js supports skips them (`noModule`). The build fails if a list is missing or empty, if a listed file isn't found, or if a file kept holds Clerk's code, so the teacher pages' code stays off a student's phone.
  - **A weight budget:** the build prints the JavaScript the practice page loads, compressed with brotli as Vercel serves it, and fails above 250 kB. It was about 192 kB when the budget was set.
  - Every other request goes to the network as if there were no worker. There is no runtime caching.
  - `client/cache-rules.ts` holds the allowlist and what's required. The build fails if the precache list holds anything else or misses the page, the manifest or the static files, and an end-to-end test checks what the browser actually keeps.
  - Query parameters are ignored when matching, except Next.js's `_rsc`, which marks a request for server data.
- **Without internet, Darsi's plain address opens the practice app.** Someone who types the address, instead of opening `/practice` or the icon, would otherwise get the browser's "no internet" page and think Darsi doesn't work offline.
  - A second worker, `public/home-worker.js`, is registered for `/`. It answers for the home page's address only, and only when the request fails: it then redirects to `/practice`, which the first worker serves from the phone.
  - A worker for `/` covers the whole site, so for every other address, the sign-in and teacher pages included, it does nothing and the browser asks the server. It keeps nothing on the phone.
  - The practice app registers it once its own files are on the phone, so a phone that never opened the practice app, such as a teacher's, doesn't have it.
  - Widening the first worker's scope to `/` was the alternative. It would have controlled the sign-in and teacher pages with a list of files, held back its own updates while any of them was open, and left the old registration to remove from every phone.
  - It waits for the request to fail, with no time limit of its own: on a slow connection, the home page still comes, and nobody is moved to the practice app by mistake.
- **Installing Darsi:** its icon on the home screen opens the practice app directly. The end of the starting point and a page in the menu ([ADR 018](018-the-practice-app.md)) both say how, and neither is there in the installed app (`client/installed-app.ts`).
  - Where the browser offers to install the app (`beforeinstallprompt`, in Chrome and browsers built on it), a button opens the phone's install window (`client/install-offer.ts`). The offer works once: if the student closes the window, the written steps come back until the browser makes another. The phone decides whether the new icon goes on its home screen or only in its list of apps, and a page can't change that, so the text that follows says how to move it.
  - Everywhere else the steps are written, for Android or for an iPhone or iPad, whose browsers have no such offer. A computer without an offer shows no steps.
- **The practice app is one page.** Its screens (lessons, diagnostic, practice, progress) switch inside `/practice`. The address changes with `history.pushState` (for example `/practice?skill=…`), which Next.js supports without a server request, so every screen works offline and the Android back button still works.
- **Updates wait for the next opening.** After a deployment, the new version downloads in the background while the practice app is open, and is used the next time it opens, never under a page in use. The old version's files are removed then.
  - The browser itself changes versions only once every practice page is closed. On a phone that can take weeks: a tab stays in the browser, and swiping the browser away doesn't always close it.
  - So each time the practice page loads, before any of its screens shows, it asks a downloaded version to take over (`client/update.ts`), then loads again at the same address. The new version is already on the phone, so this works offline too. The header shows meanwhile, but can't be used yet.
  - The new version's worker decides (`client/service-worker/sw.ts`), since only a worker knows every page that's open: it refuses while the practice app is open in another tab, which may be in the middle of a round. The sign-in and teacher pages don't count.
  - If it takes more than 3 seconds, the page opens on the version it has, and the next opening tries again. The request says when that is, so a worker that reads it later refuses.
  - A page about Darsi ends with the version it runs: the code's commit, when the build knows it (Vercel's do), and a hash of the content, since new lessons can come with the same code.
- **No worker in development.** `pnpm dev` doesn't register one, and it removes any worker left from a production run on the same address.
- **The phone-side store is IndexedDB, through `idb`** (`client/store.ts`). `idb` is a small typed wrapper (about 1 KB) over the browser's API.
  - The database `darsi` has two stores:
    - `attempts`, keyed by the ID the phone gives each answer, with an index on student and status;
    - `device`, which holds the current student.
  - Each answer is `waiting` (only on this phone) or `synced` (the server has it), and belongs to one student. A student's queue is that student's waiting answers.
  - Saving the same answer twice keeps it once, and a synced answer never goes back to waiting. Marking answers as synced only changes the named student's answers.
  - Changes are announced within the page, so the screen updates.
  - Each new database version adds a step to `upgrade`. Until the app has real users, a step may clear the stores instead of migrating them.
- **Persistent storage** is requested (`navigator.storage.persist()`) each time the practice app opens. Chrome decides without asking the user.
- **The sync line** at the top of the practice app shows whether the phone is offline (`navigator.onLine`) and how many of the current student's answers are waiting. The counted word follows Arabic's plural forms, picked by `messages/plural.ts`.
- **Tests:**
  - unit tests of the store with `fake-indexeddb`, of the allowlist, of reading the page's files (on a small fake build) and of the plural forms;
  - end-to-end tests on a production build with Playwright's offline mode: the page must come from the service worker with no failed request, and a control proves that a page that was never saved doesn't open. The browser's cache must hold only allowed paths, and no script with Clerk's code;
  - end-to-end tests of an update, through a small server in front of the test one that changes the practice page and `sw.js` as a new build would (`e2e/helpers/deployments.ts`).

## Consequences

- The offline copy works with Turbopack and `cacheComponents`, and Next.js's rendering is untouched.
- A sign-in or teacher page can't be served from the phone. The first worker's scope and the allowlist each guarantee it, the second worker holds no files, and both the build and the tests check it.
- On a student's phone, the browser starts the second worker before asking the server for a sign-in or teacher page, which can add a short delay. Removing that worker one day means shipping a version that unregisters itself, since phones keep it otherwise.
- On Wi-Fi without internet, where a request can wait long before failing, the plain address takes as long to open the practice app. `/practice` and the icon open at once.
- The phone keeps only what the practice page loads: 31 URLs, about 920 kB uncompressed (fonts included) when this was set, instead of every static file of the app. Before, it kept the teacher pages' code too, Clerk's included, because the build's file patterns can't tell which file belongs to which page.
- The page's lists are Next.js's internal files, not a public API. If a Next.js update moves or reshapes them, the build stops with a message naming the list, rather than leaving the phone without the practice app; reading them is then updated, with a short trial on a build with Vercel's adapter.
- A deployment reaches a phone at its second opening: the first downloads the new version, the next one uses it. An app left open in the background, never loaded again, stays on its version until then. A phone on a version from before this rule changes once, the old way, when all its practice pages are closed.
- The page that asks is always older than the worker that answers, so their message (`client/update-request.ts`) must keep its form.
- If the 3 seconds end in the moment between the worker's agreement and its taking over, the page keeps running the old code beside the new version. All its code is loaded by then, so nothing it needs is missing; loading parts of the practice app later, on demand, would change that.
- A second tab that starts opening in that same moment (about 25 ms when measured) may ask for files of the old version that are already gone, and stay on its loading line until it's loaded again. No answer is lost. It takes two tabs opening at once with a new version waiting, so the worker doesn't guard against it.
- The practice page (about 3 KB) is downloaded again with every deployment, and the static files only when they change.
- Local and CI builds have no build adapter, so the end-to-end tests don't see Vercel's layout; the build's check of the list is what catches a page missing there.
- The build has a second step, and its output only exists in production builds. Serwist's config function deletes `public/sw.js` when it's loaded, so only the build should load `serwist.config.ts`.
- "Online" isn't proof that the server answers: a phone on Wi-Fi without internet counts as online. The sync itself will show when the server can't be reached.
- Changes made in another tab aren't announced to the sync line. A phone normally has one.
- If configurator mode stops working with a future Next.js, a hand-written worker with the same allowlist can replace it. The registration, the allowlist and the tests stay.
