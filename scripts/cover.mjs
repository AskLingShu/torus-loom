import { parseArgs } from 'node:util';
import { join } from 'node:path';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { ffmpeg, launch, root, scene, sizes } from './render-tools.mjs';

const {values} = parseArgs({options: Object.fromEntries(
  ['styles','ar','tx','ver','cam'].map(name => [name, {type:'string'}])
)});
const times = { A:16.67, B:31.3, C:5, T:30.6 };
const cameras = {
  A:{'16x9':'2500,.95,.03,0,-380,0','4x3':'2350,.95,.03,0,-350,0'},
  T:{'3x4':'2450,.93,.04,0,150,205','9x16':'2700,.93,.04,0,170,330'}
};
function choices(input, allowed) {
  const items = input.split(',').map(s => s.trim());
  if (items.some(item => !allowed.includes(item))) throw new Error('Expected one or more of '+allowed.join(', '));
  return [...new Set(items)];
}
const styles = choices(values.styles ?? 'A,B,C', Object.keys(times));
const aspects = choices(values.ar ?? Object.keys(sizes).join(','), Object.keys(sizes));
const variants = choices(values.tx ?? '1', ['1','2','3','4','5']);
if (values.cam !== undefined) {
  const parts = values.cam.split(',');
  if (parts.length !== 6 || parts.some(p => !p.trim() || !Number.isFinite(Number(p))) || Number(parts[0]) <= 0)
    throw new Error('Expected camera distance, azimuth, elevation, roll, x and y, with positive distance');
}
const ff = ffmpeg();
const out = join(root,'out','covers');
mkdirSync(out,{recursive:true});
const temp = mkdtempSync(join(out,'.covers-'));
let browser;
try {
  browser = await launch();
  for (const style of styles) for (const ar of aspects) for (const tx of style === 'T' ? variants : ['']) {
    const camera = values.cam ?? cameras[style]?.[ar];
    const query = {cover:style};
    if (camera) query.cam = camera;
    if (tx) query.tx = tx;
    if (values.ver !== undefined) query.ver = values.ver;
    const view = await scene(browser,ar,query);
    const name = 'cover-'+style+tx+'-'+ar;
    try {
      const png = join(temp,name+'.png'), jpg = join(temp,name+'.jpg');
      writeFileSync(png,await view.frame(times[style]));
      execFileSync(ff,['-v','error','-y','-i',png,'-frames:v','1','-q:v','2',jpg]);
      renameSync(png,join(out,name+'.png'));
      renameSync(jpg,join(out,name+'.jpg'));
    } finally { await view.page.close(); }
  }
} finally {
  try { await browser?.close(); } finally { rmSync(temp,{recursive:true,force:true}); }
}
