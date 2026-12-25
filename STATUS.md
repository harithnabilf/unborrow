# Status: Unborrow, Cosmo Hacks 2026

Deadline: January 18, 2027, 4:00 pm CST. Division: College/University. Last updated December 25, 2026.

## Works and tested

- **App:** driven in Chromium with real mouse, touch and keyboard input at 1920x1080, 1366x768, 1366x650 and 390x844, by agents that did not build it.
- **Loan maths:** 62 automated tests (`npm test`). The worked examples were calculated a second way, outside the app's code.
- **Message and calendar file:** the text was read in full and the file structure is covered by tests. The calendar file has not been imported into Google, Apple or Outlook calendar.
- **Publishing under a subpath:** the public files were built with the command in `pages.yml` and served under `/unborrow/`. The GitHub workflow itself has never run.
- **Video:** `submission/video.mp4`, 2:41, H.264, 1080p, 8.6 MB, with burned-in captions and `captions.srt`. Frames, length and loudness were checked. Nobody has listened to it from start to finish.

## Not confirmed

- **Source pages.** Every figure in `src/figures.js` is marked `search`. It was seen in search results and the page was not opened, because the sites were blocked.
- **Event page.** Devpost was blocked too, so the division, prizes, dates and form fields come from the brief. Some third-party listings describe Cosmo Hacks as a high school event with other dates, so step 1 below matters.
- **GradBuddy.** The connection in `worker/index.js` has never reached the real service. Its request format is a guess. It ships switched off and the app makes no request to it.
- **Safari, Firefox, a real phone and a real screen reader** were not tried.

## Steps left, in order

1. Open <https://cosmohacks.devpost.com/> and its rules. Confirm the College/University division, the GradBuddy prize, the start date (after December 19, 2026) and the deadline. If the division name differs, change `README.md`, `submission/FORM.md`, the footer in `index.html` and scenes 01 and 11 in `tools/video/script.json`, then render again.
2. Open the source links in the README. For each figure that matches, change `checked: 'search'` to `checked: 'primary'` in `src/figures.js`, and update the README line "How these were checked".
3. Copy this folder into a new **public** repository. Include `.gitignore` and `.github/`. Run `npm test`.
4. In that repository, choose Settings, Pages, Source, "GitHub Actions", then push. Open the live page and tear the receipt once. No secrets are needed.
5. Watch `submission/video.mp4` once with sound. Upload it to YouTube as public or unlisted, with `submission/captions.srt` as the captions.
6. Fill in the three links marked TO FILL in `submission/FORM.md` and the two in `README.md`.
7. Paste `submission/FORM.md` into Devpost. Add `submission/thumb.png` and the three screenshots. Select the College+ division and GradBuddy Best Overall Project.
8. Harith reads `submission/EXPLAIN.md` (five minutes), then submit before the deadline.

Optional: to try GradBuddy, read its own API documentation first, correct the request in `offerGradBuddy()` in `src/app.js`, and follow the notes in `wrangler.toml`. If it works, update every sentence that says it is untested.

## Rendering the video again

`tools/video/README.md` lists what the build needs. It takes about five minutes. The recorder stops if the spoken numbers no longer match `src/core.js`.
