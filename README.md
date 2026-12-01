# TorusLoom

[![Check](https://github.com/AskLingShu/torus-loom/actions/workflows/check.yml/badge.svg)](https://github.com/AskLingShu/torus-loom/actions/workflows/check.yml)
[![Release](https://img.shields.io/github/v/release/AskLingShu/torus-loom?color=E0674D)](https://github.com/AskLingShu/torus-loom/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-E0674D)](https://asklingshu.github.io/torus-loom/)

**English** | [简体中文](README.zh-CN.md)

TorusLoom animates a **synthetic corpus** with a perspective torus, sample page streams and an animated dashboard. The demo runs in a browser from local files. The optional exporter renders individual Canvas frames and encodes them as H.264 video.

[Live demo](https://asklingshu.github.io/torus-loom/) · [Portrait demo](https://asklingshu.github.io/torus-loom/?ar=9x16) · [Silent 1080p60 and 720p30 videos](https://github.com/AskLingShu/torus-loom/releases/latest)

<p align="center">
  <img src="assets/demo-preview.gif" alt="TorusLoom Motion Preview" width="100%" />
</p>

<p align="center">
  <img src="assets/cover-16x9.jpg" alt="TorusLoom 16:9 Cover" width="100%" />
</p>

<p align="center">
  <img src="assets/preview-grid.jpg" alt="TorusLoom Timeline Preview Grid" width="68%" />
  <img src="assets/cover-3x4.jpg" alt="TorusLoom Portrait 3:4 Cover" width="29%" />
</p>

## Live Preview & Interactive Controls

Open `index.html` locally or visit the [Live Demo](https://asklingshu.github.io/torus-loom/):

| Control / Query | Action |
|---|---|
| `1` – `4` | Switch camera presets (`OVERVIEW`, `FLUX`, `INGEST`, `MACRO`) |
| `0` | Return to automatic scripted camera |
| `Space` | Pause / resume playback |
| `←` / `→` | Seek `-1s` / `+1s` |
| `?ar=9x16` | Switch aspect ratio (`16x9`, `4x3`, `3x4`, `9x16`) |
| `?t=12.5` | Freeze at a specific timestamp (seconds) |
| `?cover=A\|B\|C` | Preview in-engine cover layouts (`?cover=T&tx=2` for top-title portrait covers) |

## Configure the demo

Edit the brand, sample books, counters and labels in [config.js](config.js). Keep the four output entries and the book chapter and quotation arrays. Animation timing, panel layout and some UI labels live in [index.html](index.html). Values shown in the demo are illustrative.

## Render locally

Use Node.js 20 or newer, npm and FFmpeg with the libx264 and AAC encoders. Put FFmpeg on PATH, set the FFMPEG environment variable to its executable, or install imageio-ffmpeg in the active Python environment. Install Chinese fonts such as Noto Sans CJK SC and Noto Serif CJK SC for readable glyphs. The browser, OS and fonts affect pixels. Live playback speed depends on the device.

Run these commands from the repository root. On Linux, use `npx playwright install --with-deps chromium` for the browser installation step. The installer may request system package privileges.

```sh
npm ci
npx playwright install chromium
npm run stills
npm run export
npm run export:portrait
npm run cover
```

The contact sheet, videos and covers are saved under `out/`. The default video spans 64 beats at 122 BPM (about 31.48 s). H.264 uses lossy compression. To render a time range with two workers or select a cover variant:

```sh
node scripts/export.mjs video 2 5 --ar 3x4 --fps 30 --workers 2 --crf 17 --name excerpt
node scripts/cover.mjs --styles T --ar 3x4 --tx 2
```

## Optional audio and verification

Use an audio track you have permission to distribute. The selected window must fit in the source. The analyzer writes a trimmed clip and a JSON envelope under `out/`. Pass both to the exporter. Python 3.11 is used in CI. On systems that name the interpreter `python3`, substitute that command below. Use a virtual environment for Python packages.

```sh
python -m pip install -r requirements.txt
python scripts/bgm.py path/to/music.wav --start 0 --bpm 122 --beats 64
node scripts/export.mjs video --audio out/bgm-cut.m4a --envelope out/bgm-envelope.json --name with-audio
npm test
```

The repository previews and release videos use the synthetic demo and contain no soundtrack. See [contributing](CONTRIBUTING.md) and the [MIT license](LICENSE).
