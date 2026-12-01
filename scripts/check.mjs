import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ffmpeg, launch, root, scene, sizes } from './render-tools.mjs';

const browser = await launch();
try {
  for (const ar of Object.keys(sizes)) {
    const times = [0,5,6.7,12,17,22,30.5];
    const hashes = new Map();
    for (const order of [times, [...times].reverse()]) {
      const view = await scene(browser, ar);
      for (const t of order) {
        const png = await view.frame(t);
        assert.equal(png.readUInt32BE(16),sizes[ar][0]);
        assert.equal(png.readUInt32BE(20),sizes[ar][1]);
        const hash = createHash('sha256').update(png).digest('hex');
        if (hashes.has(t)) assert.equal(hash,hashes.get(t),'Frame depends on seek order at '+ar+' '+t);
        hashes.set(t,hash);
      }
      await view.page.close();
    }
    assert.equal(new Set(hashes.values()).size,times.length);
  }
  const mobile = await browser.newPage({viewport:{width:390,height:844}});
  await mobile.goto(pathToFileURL(join(root,'index.html')).href+'?ar=constructor&t=12.5');
  assert.deepEqual(await mobile.evaluate(()=>window.VIDEO_SIZE),sizes['16x9']);
  assert.equal(await mobile.evaluate(()=>window.__v),12.5);
  const bounds = await mobile.locator('canvas').boundingBox();
  assert.ok(bounds.x>=-1 && bounds.x+bounds.width<=391 && bounds.y>=-1 && bounds.y+bounds.height<=845);
} finally { await browser.close(); }

const out = join(root,'out');
mkdirSync(out,{recursive:true});
const temp = mkdtempSync(join(out,"check-"));
const name = basename(temp)+"'s clip";
const mp4 = join(out,name+'.mp4');
const ff = ffmpeg();
function nodeScript(script,...args) {
  execFileSync(process.execPath,[join(root,'scripts',script),...args],{cwd:dirname(out),stdio:'inherit'});
}
try {
  const wav = join(temp,'tone.wav'), clip = join(temp,'clip.m4a'), env = join(temp,'beats.json');
  execFileSync(ff,['-v','error','-f','lavfi','-i','sine=frequency=220:duration=2',wav]);
  const python = process.env.PYTHON ?? (process.platform==='win32'?'python':'python3');
  const args = [join(root,'scripts','bgm.py'),wav,'--bpm','120','--beats','2','--fps','12','--out-env',env,'--out-audio',clip];
  execFileSync(python,args,{stdio:'inherit'});
  const envelope = JSON.parse(readFileSync(env,'utf8'));
  assert.equal(envelope.kick.length,12);
  const rejected = spawnSync(python,[...args,'--start','1.8'],{encoding:'utf8'});
  assert.match(rejected.stderr,/Source ends before/);
  const viewBrowser = await launch();
  try {
    const view = await scene(viewBrowser,'16x9',{},env);
    assert.equal(view.duration,1);
    assert.equal(await view.page.evaluate(()=>getBeatEnvelope(0).kick),envelope.kick[0]);
  } finally { await viewBrowser.close(); }
  nodeScript('export.mjs','video','0','1','--fps','4','--workers','2','--envelope',env,'--audio',clip,'--name',name);
  const frames = execFileSync(ff,['-v','error','-i',mp4,'-map','0:v:0','-f','framemd5','-'],{encoding:'utf8'}).split(/\r?\n/).filter(line=>/^\d+,/.test(line));
  assert.equal(frames.length,4);
  execFileSync(ff,['-v','error','-i',mp4,'-map','0:a:0','-f','null','-']);
  const bad = spawnSync(process.execPath,[join(root,'scripts','export.mjs'),'video','2','1','--name',name],{encoding:'utf8'});
  assert.match(bad.stderr,/Invalid time interval/);
  assert.ok(existsSync(mp4));
} finally {
  rmSync(mp4,{force:true});
  rmSync(temp,{recursive:true,force:true});
}
console.log('Passed four aspect ratios, seek order, mobile viewport, audio analysis, parallel encoding and media decoding.');
