#!/usr/bin/env python3
"""Make one WAV per scene with Kokoro, plus timing.json for the recorder and captions.

Each caption line is spoken on its own and joined with a short gap, so the
start and end of every line is known exactly instead of guessed.

Environment:
  KOKORO_MODEL   path to the Kokoro ONNX model    (required)
  KOKORO_VOICES  path to the voices .npz file     (required)
  KOKORO_VOICE   voice name, default from script.json
  VIDEO_WORK     output folder, default <temp>/unborrow-video
"""
import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get("VIDEO_WORK") or Path(tempfile.gettempdir()) / "unborrow-video")


def need(name):
    path = os.environ.get(name)
    if not path or not Path(path).is_file():
        sys.exit(f"{name} must point to an existing file (got {path!r}). See tools/video/README.md")
    return path


def trim(audio, rate, floor=0.004, pad=0.04):
    """Cut the silence Kokoro leaves at both ends, so gaps are the ones we choose."""
    loud = np.flatnonzero(np.abs(audio) > floor)
    if not loud.size:
        raise RuntimeError("Kokoro returned silence")
    keep = int(pad * rate)
    return audio[max(0, loud[0] - keep) : loud[-1] + keep]


def main():
    script = json.loads((HERE / "script.json").read_text())
    voice = os.environ.get("KOKORO_VOICE") or script["voice"]
    speed = float(script["speed"])
    model, voices = need("KOKORO_MODEL"), need("KOKORO_VOICES")
    audio_dir, cache = WORK / "audio", WORK / "cache"
    audio_dir.mkdir(parents=True, exist_ok=True)
    cache.mkdir(parents=True, exist_ok=True)

    engine = None
    scenes, total = [], 0.0
    for scene in script["scenes"]:
        parts, lines, clock, rate = [], [], 0.0, 24000
        for i, line in enumerate(scene["lines"]):
            text = line.get("say") or line["text"]
            key = hashlib.sha256(f"{Path(model).name}|{voice}|{speed}|{text}".encode()).hexdigest()[:20]
            hit = cache / f"{key}.wav"
            if hit.exists():
                audio, rate = sf.read(hit, dtype="float32")
            else:
                if engine is None:
                    from kokoro_onnx import Kokoro
                    engine = Kokoro(model, voices)
                audio, rate = engine.create(text, voice=voice, speed=speed, lang="en-us")
                audio = trim(np.asarray(audio, dtype=np.float32).reshape(-1), rate)
                sf.write(hit, audio, rate)
            if i:
                parts.append(np.zeros(int(script["lineGap"] * rate), dtype=np.float32))
                clock += len(parts[-1]) / rate
            start = clock
            parts.append(audio)
            clock += len(audio) / rate
            lines.append({"text": line["text"], "start": round(start, 3), "end": round(clock, 3)})
        wav = audio_dir / f"{scene['id']}.wav"
        sf.write(wav, np.concatenate(parts), rate)
        hold = script["sceneLead"] + clock + script["sceneTail"]
        total += hold
        scenes.append({"id": scene["id"], "wav": str(wav), "speech": round(clock, 3), "hold": round(hold, 3), "lines": lines})
        print(f"{scene['id']:<14} speech {clock:6.2f}s  scene {hold:6.2f}s")

    speech = sum(s["speech"] for s in scenes)
    (WORK / "timing.json").write_text(json.dumps({"voice": voice, "speech": round(speech, 3), "total": round(total, 3), "scenes": scenes}, indent=2))
    print(f"{'speech':<14} {speech:.2f}s")
    print(f"{'planned video':<14} {total:.2f}s ({int(total // 60)}:{total % 60:04.1f})")
    if not script["minSeconds"] <= total <= script["maxSeconds"]:
        sys.exit(f"Planned length is outside {script['minSeconds']} to {script['maxSeconds']} seconds")


if __name__ == "__main__":
    main()
