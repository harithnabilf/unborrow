# Status: Unborrow, Cosmo Hacks 2026

Deadline: January 18, 2027, 4:00 pm CST. Division: College/University. Last updated December 25, 2026.

## Works and tested

- **Receipt and dial:** driven in Chromium with real mouse, touch and keyboard input at 1920x1080, 1366x768, 1366x650 and 390x844, by agents that did not build it. This was before the GradBuddy panel was added to the page.
- **Loan math:** automated tests, run with `npm test`. The worked examples were calculated a second way, outside the app's code.
- **Published figures:** the source of each of the five figures in `src/figures.js` was opened and read on December 25, 2026.
- **GradBuddy panel:** run on the finished page in Chromium at 1366x768 against the real service on December 25, 2026, with the sample student in GradBuddy's documentation. It sent nothing before the panel was used, then showed the numbers in the README. The automated tests replay those saved answers and never contact GradBuddy. They also check that the GradBuddy numbers in the documents match the saved answers.
- **Message and calendar file:** the text was read in full and the file structure is covered by tests. The calendar file has not been imported into Google, Apple or Outlook calendar.
- **Publishing:** a test runs the copy command in `.github/workflows/pages.yml` and checks that everything the page loads is in the copy. An earlier copy was served under `/unborrow/` and worked. The GitHub workflow itself has never run.
- **Video:** `submission/video.mp4` and `submission/captions.srt` were made from the finished page on December 25, 2026. The GradBuddy scene shows real answers from the service. Still frames from every scene were checked by eye, and the captions match the script.

## Not confirmed

- **Event page.** The Devpost page turns away automated visits, so it was not read directly. Search results for the official site and Devpost agree on the College/University division, the $400, $200 and $100 prizes and the December 19 to January 18 dates. They show $300 of GradBuddy awards in total. The form fields have not been seen.
- **Where the plan link opens.** On December 25, 2026, the links in GradBuddy's answers opened on `uat.gradbuddy.io`, not `gradbuddy.io`. That name suggests a test site. The link loaded, but check it again before you submit.
- **Two government sites.** ecfr.gov and federalregister.gov turn away automated visits to their web pages, so their text was read through their data services. Open those three `README.md` links once in a normal browser.
- **Video sound.** No person has listened to `submission/video.mp4`. A simple speech recognition program was run on it as a rough check.
- **Safari, Firefox, a real phone and a real screen reader** were not tried.
- **Students.** None have tried the app.

## Steps left, in order

1. Open <https://cosmohacks.devpost.com/> and its rules in a normal browser. Confirm the College/University division, the prizes (including the exact name of the GradBuddy one), the deadline and the form fields. If the division name differs, change `README.md`, `submission/FORM.md`, the footer in `index.html` and the first and last scenes in `tools/video/script.json`, then render the video again.
2. Harith decides whether the app should tell GradBuddy its name. GradBuddy asks apps to do this, and it is optional. If yes, set `PARTNER = 'unborrow'` in `src/gradbuddy.js` before publishing.
3. Copy this folder into a new **public** repository. Include `.gitignore` and `.github/`. Run `npm test`.
4. In that repository, choose Settings, Pages, Source, "GitHub Actions", then push. No secrets are needed.
5. Open the live page. Tear the receipt once, then press "Use a sample student" in the GradBuddy panel, ask for both plans and open the plan link.
6. Watch `submission/video.mp4` once with sound. Upload it to YouTube as public or unlisted, with `submission/captions.srt` as the captions.
7. Fill in the three links marked TO FILL in `submission/FORM.md` and the two in `README.md`, then push again.
8. Paste `submission/FORM.md` into Devpost. Add `submission/thumb.png` and the three screenshots. Select the College+ division and GradBuddy Best Overall Project.
9. Harith reads `submission/EXPLAIN.md` (five minutes), then submits before the deadline.

## If you change the page or the video script

Render the video again. `tools/video/README.md` lists what the build needs. It takes about five minutes. The recorder stops if the spoken loan numbers no longer match `src/core.js`.
