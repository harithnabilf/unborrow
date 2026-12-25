// Turn timeline.json into submission/captions.srt and the burned-in captions (captions.ass).
// Captions sit in their own band under the app, so they cannot cover any part of it.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [work, srtPath] = process.argv.slice(2);
const script = JSON.parse(readFileSync(new URL('./script.json', import.meta.url), 'utf8'));
const { scenes } = JSON.parse(readFileSync(join(work, 'timeline.json'), 'utf8'));
const cues = scenes.flatMap((s) => s.lines.map((l) => ({ from: s.speechAt + l.start, to: s.speechAt + l.end + 0.2, text: l.text })));
cues.forEach((c, i) => { if (cues[i + 1]) c.to = Math.min(c.to, cues[i + 1].from - 0.02); });
cues[0].from = 0; // the division line is on screen from the first frame

const stamp = (s, comma) => {
  const unit = comma ? 1000 : 100;
  const n = Math.round(s * unit);
  const p = (v, w = 2) => String(v).padStart(w, '0');
  const whole = Math.floor(n / unit);
  return comma
    ? `${p(Math.floor(whole / 3600))}:${p(Math.floor(whole / 60) % 60)}:${p(whole % 60)},${p(n % unit, 3)}`
    : `${Math.floor(whole / 3600)}:${p(Math.floor(whole / 60) % 60)}:${p(whole % 60)}.${p(n % unit)}`;
};
// Two balanced lines when one would be too wide.
const wrap = (text, max) => {
  if (text.length <= max) return [text];
  const spaces = [...text.matchAll(/ /g)].map((m) => m.index);
  const cut = spaces.reduce((a, b) => (Math.abs(b - text.length / 2) < Math.abs(a - text.length / 2) ? b : a));
  return [text.slice(0, cut), text.slice(cut + 1)];
};

writeFileSync(srtPath, cues.map((c, i) => `${i + 1}\n${stamp(c.from, true)} --> ${stamp(c.to, true)}\n${wrap(c.text, 60).join('\n')}\n`).join('\n'));

const { band, textColor } = script.view;
const bgr = `&H00${textColor.slice(4)}${textColor.slice(2, 4)}${textColor.slice(0, 2)}`;
writeFileSync(join(work, 'captions.ass'), `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Inter,42,${bgr},${bgr},&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,60,60,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${cues.map((c) => `Dialogue: 0,${stamp(c.from)},${stamp(c.to)},Cap,,0,0,0,,{\\pos(960,${1080 - band / 2})}${wrap(c.text, 74).join('\\N')}`).join('\n')}
`);
console.log(`${cues.length} captions`);
