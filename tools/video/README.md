# Demo video pipeline

One command narrates, records the real app, and writes `submission/video.mp4` and `submission/captions.srt`:

```sh
KOKORO_PYTHON=/path/to/venv/bin/python \
KOKORO_MODEL=/path/to/kokoro.onnx \
KOKORO_VOICES=/path/to/voices.npz \
NODE_PATH="$(npm root -g)" \
tools/video/build.sh
```

You need Node 20 or later, Playwright with Chromium, ffmpeg with libass, the Inter font, and a Python that has `kokoro-onnx`, `numpy` and `soundfile`. The model and voice files are not in this repo.

| File | Job |
| --- | --- |
| `script.json` | The scenes. Each line has `text` (the caption) and, where numbers must be read aloud, `say` (what the voice says). `actions` are what the mouse does, timed from the start of a line. |
| `narrate.py` | Speaks every line with Kokoro, joins them into one WAV per scene, and writes `timing.json`. Unchanged lines come from a cache. |
| `record.mjs` | Opens the app in Chromium, performs the actions with a large drawn cursor, and saves the frames the browser paints. |
| `gradbuddy-replay.mjs` | Answers GradBuddy requests from `tests/fixtures`, for rehearsals and for `tools/shots.mjs`. |
| `captions.mjs` | Writes the SRT file and the burned-in captions. |
| `build.sh` | Runs all of it, mixes the sound, encodes under 9 MB, and checks the result. |

Work files go to `VIDEO_WORK` (default: a temp folder), never into the repo.

- `node tools/video/record.mjs --check` checks the page and the spoken amounts without recording.
- `node tools/video/record.mjs --rehearse` runs every action and check in about a minute and saves one picture per scene to `rehearsal/`. Run it after a change to the app or the script, before a full build. It needs `timing.json` from `narrate.py`.
- `node tools/video/record.mjs --rehearse --live` does the same with the real GradBuddy service.
- `SKIP_NARRATE=1` or `SKIP_RECORD=1` reuses the last run of that step.
- `BASE_URL=https://...` records a deployed copy instead of the local one.

## The GradBuddy scene

A recording always asks the real GradBuddy service, so it needs an internet connection. It makes four requests: the colleges in one state, one college's majors, and two plans. It sends only the sample student in GradBuddy's own documentation. A rehearsal makes no request to the service unless you add `--live`.

## What stops a bad video

The recorder stops with an error if:

- an amount in the narration no longer matches `src/core.js`
- GradBuddy's answers come too late for the narration, or no longer round to the amounts it speaks (`gradbuddy.spoken` in `script.json`)
- the tests in `tests/` fail (the pass count on screen comes from a run made just before recording)
- the drag, the dial, the copy button or the download does not work
- the stamp, or the line through the fee and interest, does not match the narration (drawn through day 119, faded on day 120, gone on day 121)
- the copied message does not give the planned date or ask about next term's loan, or the calendar file does not have two reminders
- the browser sends frames that are not 1920 by 964
- the page logs an error, or an action runs past its narration

The app is recorded at 1920 by 964 pixels, and the captions sit in a 116 pixel band under it. They cannot cover the tear line, the stamp or the results. The scenes are recorded one after another in real time. Two browsers at once were tried on 4 CPU cores and each painted about half as many frames per second.

The voice is synthetic (Kokoro, `af_heart`), and the video says so.
