import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const sizes = { '16x9': [1920,1080], '4x3': [1440,1080], '3x4': [1080,1440], '9x16': [1080,1920] };

export function ffmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  try { execFileSync('ffmpeg', ['-version'], {stdio:'ignore'}); return 'ffmpeg'; } catch {}
  for (const python of ['python3','python']) {
    try { return execFileSync(python,['-c','import imageio_ffmpeg as f; print(f.get_ffmpeg_exe())'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim(); } catch {}
  }
  throw new Error('Install FFmpeg with libx264 or set FFMPEG to its executable.');
}

export async function launch() {
  const args = ['--disable-accelerated-2d-canvas','--disable-gpu','--force-color-profile=srgb'];
  let cause;
  for (const channel of [undefined,'chrome','msedge']) {
    try { return await chromium.launch({channel,args}); } catch (e) { cause=e; }
  }
  throw new Error('Install Chromium with npx playwright install --with-deps chromium.',{cause});
}

export async function scene(browser, ar, query={}, envelope) {
  if (!Object.hasOwn(sizes,ar)) throw new Error('Unknown aspect ratio: '+ar);
  const [width,height]=sizes[ar];
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
  let failure;
  page.on('pageerror',e=>{failure=e;});
  if(envelope) {
    const data=JSON.parse(readFileSync(envelope,'utf8'));
    const n=Math.round(data.beats*60/data.bpm*data.fps);
    if (!(Number.isFinite(data.bpm) && data.bpm>0 && Number.isInteger(data.beats) && data.beats>0 && Number.isInteger(data.fps) && data.fps>0 && n>0 &&
      ['kick','snare','energy'].every(k=>Array.isArray(data[k]) && data[k].length===n && data[k].every(v=>Number.isFinite(v)&&v>=0&&v<=1)))) throw new Error('Invalid beat envelope');
    await page.addInitScript(d=>{window.__BGM_ENV=d;},data);
  }
  const url=pathToFileURL(join(root,'index.html'));
  url.search=new URLSearchParams({ar,export:'1',...query});
  await page.goto(url.href);
  if(failure) throw failure;
  await page.evaluate(()=>document.fonts.ready);
  return { page, duration:await page.evaluate(()=>window.VIDEO_DURATION), async frame(time) {
    const png=await page.evaluate(t=>{
      window.renderFrame(t);
      return document.getElementById('c').toDataURL('image/png').split(',')[1];
    },time);
    if(failure) throw failure;
    return Buffer.from(png,'base64');
  }};
}
