// Run from this folder with node render.mjs [cuts ...]. Set STILLS=1 for a lighting check.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';

const out = '../../public/training/film/';
const fps = 30;
mkdirSync(out, { recursive: true });
const bundle = await build({entryPoints:['scene.js'], bundle:true, write:false, loader:{'.webp':'dataurl'}});
const browser = await chromium.launch({ channel:'chrome', args:['--enable-webgl', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text()); });
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const demos = await page.evaluate(() => window.setup());
  const kinds = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(demos);
  const frame = async t => Buffer.from(await page.evaluate(t => window.paint(t), t), 'base64');
  for (const kind of kinds) {
    console.time(kind);
    const {duration,still} = demos[kind];
    await page.evaluate(key => window.setDrill(key), kind);
    writeFileSync(out+kind+'.jpg',Buffer.from(await page.evaluate(t=>window.paint(t,.78),still),'base64'));
    if (process.env.STRIP) {
      for(let i=0;i<16;i++) {
        writeFileSync(process.env.STRIP+'/'+kind+i+'.jpg',await frame((i+.5)*duration/16));
      }
      continue;
    }
    if (process.env.STILLS) continue;
    const encoder = spawn(ffmpeg.path,['-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),
      '-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-threads','4','-pix_fmt','yuv420p',
      '-colorspace','bt709','-vf','scale=out_color_matrix=bt709','-crf','20','-preset','medium','-g','90',
      '-movflags','+faststart',out+kind+'.mp4'],{stdio:['pipe','ignore','inherit']});
    const done = once(encoder,'close');
    for (let i=0;i<Math.round(fps*duration);i++) {
      if (!encoder.stdin.write(await frame(i/fps))) await once(encoder.stdin,'drain');
    }
    encoder.stdin.end();
    if ((await done)[0] !== 0) throw new Error('Encoding failed: '+kind);
    console.timeEnd(kind);
  }
} finally {
  await browser.close();
}
