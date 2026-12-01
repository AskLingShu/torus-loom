import { parseArgs } from 'node:util';
import { join } from 'node:path';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { availableParallelism } from 'node:os';
import { ffmpeg, launch, root, scene, sizes } from './render-tools.mjs';

const {positionals:[mode,...params],values:opt}=parseArgs({
  allowPositionals:true, options:Object.fromEntries(['fps','workers','name','audio','envelope','crf','cols','ar'].map(k=>[k,{type:'string'}]))
});
function integer(value,low,high,label) {
  const n=Number(value);
  if(!Number.isInteger(n)||n<low||n>high) throw new Error(label+' must be an integer from '+low+' to '+high);
  return n;
}
if(!['video','stills'].includes(mode)||params.length>2) throw new Error('Usage: export.mjs video [from to] | stills <times> [name]');
const ar=opt.ar??'16x9';
if(!Object.hasOwn(sizes,ar)) throw new Error('Unknown aspect ratio');
const fps=integer(opt.fps??60,1,60,'fps');
const workers=integer(opt.workers??Math.min(4,availableParallelism()),1,32,'workers');
const crf=integer(opt.crf??17,1,51,'crf');
const cols=integer(opt.cols??3,1,32,'cols');
const name=opt.name??(mode==='stills'?params[1]??'stills':'torus-loom-'+ar+'-'+fps+'fps');
if(!name.trim()||/[<>:"/\\|?*\x00-\x1f]/.test(name)||/[. ]$/.test(name)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name)) throw new Error('Use a portable file name without directory separators');
const times=mode==='stills'?(params[0]??'').split(',').map(s=>s.trim()?Number(s):NaN):[];
if(times.some(t=>!Number.isFinite(t)||t<0)) throw new Error('Expected nonnegative capture times');
const from=Number(params[0]??0), end=params[1]===undefined?undefined:Number(params[1]);
if(mode==='video'&&(!Number.isFinite(from)||from<0||(end!==undefined&&(!Number.isFinite(end)||end<=from)))) throw new Error('Invalid time interval');
const ff=ffmpeg(), out=join(root,'out');
mkdirSync(out,{recursive:true});
const tmp=mkdtempSync(join(out,'.render-'));
let browser;
try {
  browser=await launch();
  const first=await scene(browser,ar,{},opt.envelope);
  const to=end??first.duration;
  if(mode==='stills') {
    if(times.some(t=>t>first.duration)) throw new Error('Capture time exceeds duration');
    for(const [i,t] of times.entries()) writeFileSync(join(tmp,i+'.png'),await first.frame(t));
    const jpg=join(tmp,'sheet.jpg');
    execFileSync(ff,['-v','error','-y','-i',join(tmp,'%d.png'),'-vf','scale='+(sizes[ar][0]>sizes[ar][1]?960:480)+':-1,tile='+cols+'x'+Math.ceil(times.length/cols)+':padding=6','-frames:v','1','-q:v','3',jpg]);
    renameSync(jpg,join(out,name+'.jpg'));
  } else {
    const count=Math.round((to-from)*fps);
    if(to>first.duration||count<1) throw new Error('Requested interval exceeds duration or contains no frames');
    const per=Math.ceil(count/workers);
    const segments=[];
    const abort=new AbortController();
    async function encode(start,idx) {
      const view=idx===0?first:await scene(browser,ar,{},opt.envelope);
      const filename='part-'+idx+'.mp4';
      segments[idx]=filename;
      const enc=spawn(ff,['-v','error','-y','-f','image2pipe','-framerate',String(fps),'-c:v','png','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','fast','-crf',String(crf),'-threads','3','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',join(tmp,filename)],{stdio:['pipe','ignore','inherit']});
      const closed=new Promise((resolve,reject)=>{
        enc.once('error',reject);
        enc.once('close',code=>code===0?resolve():reject(new Error('FFmpeg exited '+code)));
      });
      async function* frames() {
        for(let i=start;i<Math.min(start+per,count);i++){
          abort.signal.throwIfAborted();
          yield await view.frame(from+i/fps);
        }
      }
      try { await Promise.all([pipeline(frames(),enc.stdin,{signal:abort.signal}),closed]); }
      finally { enc.kill(); await closed.catch(()=>{}); await view.page.close(); }
    }
    const jobs=[];
    for(let start=0;start<count;start+=per) jobs.push(encode(start,jobs.length).catch(e=>{abort.abort(e);throw e;}));
    const failed=(await Promise.allSettled(jobs)).find(r=>r.status==='rejected');
    if(failed) throw failed.reason;
    const list=join(tmp,'parts.txt');
    writeFileSync(list,segments.map(s=>'file '+s).join('\n'));
    const args=['-v','error','-y','-f','concat','-safe','1','-i',list];
    if(opt.audio) args.push('-ss',String(from),'-i',opt.audio,'-map','0:v','-map','1:a:0','-af','loudnorm=I=-14:TP=-1:LRA=11,apad','-t',String(count/fps),'-c:a','aac','-ar','48000');
    const mp4=join(tmp,'video.mp4');
    execFileSync(ff,[...args,'-c:v','copy','-movflags','+faststart',mp4]);
    renameSync(mp4,join(out,name+'.mp4'));
  }
} finally {
  try { await browser?.close(); } finally { rmSync(tmp,{recursive:true,force:true}); }
}
console.log('Exported',name);
