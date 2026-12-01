# Contributing to TorusLoom

Keep the public demo runnable by opening `index.html` from disk. Use synthetic data and include only code, fonts and media that can be redistributed under their stated licenses. Keep sample labels and metrics in `config.js`.

When changing the renderer, seek directly to each time in export mode. Keep seeded effects independent of earlier frames. For comparisons, use the same Chromium build, operating system and installed fonts.

Follow the README installation steps, including the optional Python packages, then run:

```sh
npm test
npm run stills
node scripts/cover.mjs --styles A,T --ar 16x9,3x4 --tx 2
```

The tests compare frames captured in opposite orders, check a phone viewport, synthesize a temporary audio fixture, and decode a parallel MP4 export. Inspect the generated images for clipped text and missing glyphs.

## 中文

静态演示应支持从本机直接打开。使用合成数据，核实新增素材的分发授权。修改渲染逻辑后，按 README 安装浏览器和 Python 依赖并运行上述命令，检查横竖版的文字边界与中文字形。同一渲染环境内，直接跳转到指定时刻应当得到相同画面。
