#!/usr/bin/env bash
# One command, start to finish: narrate, record, mux.
#   KOKORO_PYTHON=... KOKORO_MODEL=... KOKORO_VOICES=... tools/video/build.sh
# Set SKIP_NARRATE=1 or SKIP_RECORD=1 to reuse the last run of that step.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../.." && pwd)"
export VIDEO_WORK="${VIDEO_WORK:-${TMPDIR:-/tmp}/unborrow-video}"
out="${VIDEO_OUT:-$root/submission}"
limit=9000000
mkdir -p "$VIDEO_WORK" "$out"

[ -n "${SKIP_NARRATE:-}" ] || "${KOKORO_PYTHON:-python3}" "$here/narrate.py"
[ -n "${SKIP_RECORD:-}" ] || node "$here/record.mjs"
node "$here/captions.mjs" "$VIDEO_WORK" "$out/captions.srt"

read -r duration band color < <(node -e '
  const fs = require("fs");
  const t = JSON.parse(fs.readFileSync(process.argv[1])), s = JSON.parse(fs.readFileSync(process.argv[2]));
  console.log(t.duration.toFixed(3), s.view.band, s.view.bandColor);' "$VIDEO_WORK/timeline.json" "$here/script.json")

# Narration: place every scene's WAV at the moment the recorder really started it.
inputs=(); filter=""; labels=""; n=0
while IFS=$'\t' read -r wav ms; do
  inputs+=(-i "$wav")
  filter+="[$n:a]aresample=48000,adelay=${ms}:all=1[a$n];"
  labels+="[a$n]"
  n=$((n + 1))
done < <(node -e '
  for (const s of JSON.parse(require("fs").readFileSync(process.argv[1])).scenes) console.log(`${s.wav}\t${Math.round(s.speechAt * 1000)}`);' "$VIDEO_WORK/timeline.json")
ffmpeg -y -v error "${inputs[@]}" -filter_complex \
  "${filter}${labels}amix=inputs=$n:normalize=0:dropout_transition=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,apad[out]" \
  -map "[out]" -t "$duration" -ac 1 "$VIDEO_WORK/narration.wav"

# Picture: app on top, caption band below. Raise CRF until the file fits.
cd "$VIDEO_WORK"
top=$((1080 - band))
for crf in 20 22 24 26 28 30; do
  ffmpeg -y -v error -f concat -safe 0 -i frames.ffconcat -i narration.wav \
    -vf "fps=30,scale=1920:${top}:flags=lanczos:out_color_matrix=bt709:out_range=tv,pad=1920:1080:0:0:color=${color},ass=captions.ass,format=yuv420p" \
    -c:v libx264 -preset slow -crf "$crf" -profile:v high -r 30 -g 150 \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
    -c:a aac -b:a 96k -t "$duration" -movflags +faststart video.mp4
  size=$(stat -c %s video.mp4 2>/dev/null || stat -f %z video.mp4)
  echo "crf $crf: $size bytes"
  [ "$size" -lt "$limit" ] && break
done
[ "$size" -lt "$limit" ] || { echo "Still over $limit bytes" >&2; exit 1; }

# Check the finished file, not the plan.
node -e '
  const p = JSON.parse(require("child_process").execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", "video.mp4"]));
  const v = p.streams.find((s) => s.codec_type === "video"), a = p.streams.find((s) => s.codec_type === "audio"), d = Number(p.format.duration);
  const { minSeconds, maxSeconds } = JSON.parse(require("fs").readFileSync(process.argv[1]));
  const bad = [];
  if (v?.codec_name !== "h264" || v.pix_fmt !== "yuv420p") bad.push("video codec");
  if (v?.width !== 1920 || v.height !== 1080 || v.r_frame_rate !== "30/1") bad.push("size or frame rate");
  if (a?.codec_name !== "aac") bad.push("audio codec");
  if (d < minSeconds || d > maxSeconds) bad.push("length " + d);
  if (bad.length) { console.error("Bad output: " + bad.join(", ")); process.exit(1); }
  console.log(`ok: ${v.codec_name} ${v.width}x${v.height} 30 fps, ${a.codec_name}, ${d.toFixed(1)}s, ${p.format.size} bytes`);' "$here/script.json"
mv video.mp4 "$out/video.mp4"
echo "Wrote $out/video.mp4 and $out/captions.srt"
