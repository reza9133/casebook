#!/usr/bin/env bash
# Turns the raw Playwright recording into seekable web video.
#   scripts/encode-demo.sh <raw.webm> <chapters.raw.json>
# Every second is a keyframe (-g 24) so a seek lands within a second, MP4 has its index first (faststart)
# and WebM has its cues first, so playback can start or jump anywhere without loading the whole file.
set -euo pipefail
RAW="$1"; CH="$2"; OUT="$(dirname "$0")/../public/demo"
mkdir -p "$OUT"
ffmpeg -y -loglevel error -i "$RAW" -an -vf "hqdn3d=4:3:6:4,fps=24,scale=1280:720:flags=lanczos,format=yuv420p" \
  -c:v libx264 -preset slow -crf 30 -profile:v high -level 4.0 -g 24 -keyint_min 24 -sc_threshold 0 \
  -movflags +faststart "$OUT/casebook-demo.mp4"
ffmpeg -y -loglevel error -i "$RAW" -an -vf "hqdn3d=4:3:6:4,fps=24,scale=1280:720:flags=lanczos" \
  -c:v libvpx-vp9 -b:v 0 -crf 40 -g 24 -keyint_min 24 -row-mt 1 -deadline good -cpu-used 2 -cues_to_front 1 "$OUT/casebook-demo.webm"
ffmpeg -y -loglevel error -ss 4 -i "$OUT/casebook-demo.mp4" -frames:v 1 -q:v 3 "$OUT/poster.jpg"
node -e '
const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));
require("fs").writeFileSync(process.argv[2], JSON.stringify(j.chapters.map(c=>({t:c.t,title:c.title,blurb:c.blurb})),null,1));' "$CH" "$OUT/chapters.json"
ls -la "$OUT"
