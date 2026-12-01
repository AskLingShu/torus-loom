# TorusLoom

[![Check](https://github.com/AskLingShu/torus-loom/actions/workflows/check.yml/badge.svg)](https://github.com/AskLingShu/torus-loom/actions/workflows/check.yml)
[![Release](https://img.shields.io/github/v/release/AskLingShu/torus-loom?color=E0674D)](https://github.com/AskLingShu/torus-loom/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-E0674D)](https://asklingshu.github.io/torus-loom/)

[English](README.md) | **简体中文**

TorusLoom 用透视圆环、书页流和动态仪表盘演示一组合成语料。浏览器可以直接打开本地文件。配套工具可将 Canvas 逐帧渲染为 H.264 视频。

[在线演示](https://asklingshu.github.io/torus-loom/) · [竖屏演示](https://asklingshu.github.io/torus-loom/?ar=9x16) · [1080p60 与 720p30 静音成片](https://github.com/AskLingShu/torus-loom/releases/latest)

<p align="center">
  <img src="assets/demo-preview.gif" alt="TorusLoom 动态效果预览" width="100%" />
</p>

<p align="center">
  <img src="assets/cover-16x9.jpg" alt="TorusLoom 16:9 封面" width="100%" />
</p>

<p align="center">
  <img src="assets/preview-grid.jpg" alt="TorusLoom 时间轴关键帧预览" width="68%" />
  <img src="assets/cover-3x4.jpg" alt="TorusLoom 3:4 竖版封面" width="29%" />
</p>

## 在线预览与交互快捷键

直接在本地打开 `index.html`，或访问 [GitHub Pages 在线演示](https://asklingshu.github.io/torus-loom/)：

| 按键 / URL 参数 | 功能说明 |
|---|---|
| `1` – `4` | 切换机位预设（`OVERVIEW`、`FLUX`、`INGEST`、`MACRO`） |
| `0` | 恢复脚本自动运镜 |
| `Space` | 暂停 / 继续播放 |
| `←` / `→` | 快退 / 快进 1 秒 |
| `?ar=9x16` | 切换画幅比例（`16x9`、`4x3`、`3x4`、`9x16`） |
| `?t=12.5` | 定格到指定时间点（单位：秒） |
| `?cover=A\|B\|C` | 预览引擎内置封面版式（`?cover=T&tx=2` 为竖版顶部标题款） |

## 配置演示数据

在 [config.js](config.js) 修改品牌、示例书目、统计数字和面板标签。保留四项输出配置，以及每本书的章节、引文数组。动画时序、面板布局与部分界面文字位于 [index.html](index.html)。画面中的数字均为演示值。

## 本地渲染

需要 Node.js 20 或更高版本、npm，以及支持 libx264 和 AAC 编码的 FFmpeg。可以将 FFmpeg 加入 PATH、设置环境变量 FFMPEG 指向其可执行文件，或在当前 Python 环境安装 imageio-ffmpeg。建议安装 Noto Sans CJK SC 和 Noto Serif CJK SC 等中文字体，避免缺字。浏览器版本、系统与字体都会影响像素结果，实时预览速度也取决于设备性能。

从仓库根目录运行以下命令。在 Linux 上，请将安装浏览器的命令替换为 `npx playwright install --with-deps chromium`，系统依赖安装可能需要管理员权限。

```sh
npm ci
npx playwright install chromium
npm run stills
npm run export
npm run export:portrait
npm run cover
```

联络表、视频和封面均写入 `out/`。默认成片为 122 BPM、64 拍，约 31.48 秒，采用 H.264 有损编码。以下示例使用两个渲染进程导出指定时间段，并生成单张竖版封面。

```sh
node scripts/export.mjs video 2 5 --ar 3x4 --fps 30 --workers 2 --crf 17 --name excerpt
node scripts/cover.mjs --styles T --ar 3x4 --tx 2
```

## 可选配乐与验证

使用你有权分发的音频，源文件须覆盖选定的整个节拍区间。分析脚本将裁剪后的音频与 JSON 节拍包络写入 `out/`，导出时同时指定两者。CI 使用 Python 3.11。建议在虚拟环境安装 Python 包。若系统命令为 `python3`，请用它替换下面的 `python`。

```sh
python -m pip install -r requirements.txt
python scripts/bgm.py path/to/music.wav --start 0 --bpm 122 --beats 64
node scripts/export.mjs video --audio out/bgm-cut.m4a --envelope out/bgm-envelope.json --name with-audio
npm test
```

仓库预览图与发行视频均由合成演示生成，成片为静音。详见[贡献说明](CONTRIBUTING.md)与 [MIT 许可证](LICENSE)。
