// Run explicitly under a browser lane. PLAYWRIGHT_MODULE points to the host's installed playwright index.mjs.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildVisualIdentity, collectVisualRegion, checkVisualQuality } from '../skills/game-verify/visual-quality.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const scratch = await mkdtemp(join(tmpdir(), 'visual-quality-browser-'));
let browser, server;
const styled = `<!doctype html><style>body{background:#241e48;margin:40px}button{font:700 24px Arial;color:#fff4c9;background:#8245c0;border:4px solid #e6b85c;border-radius:22px;padding:20px 36px;box-shadow:0 6px #50266f}</style><button id="reward">Collect reward</button>`;
let html = styled;
try {
  server = createServer((req,res) => { res.setHeader('content-type','text/html'); res.end(html); });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  browser = await chromium.launch({headless:true});
  const page = await browser.newPage({viewport:{width:390,height:844}});
  async function capture(content) {
    html = content; await writeFile(join(scratch,'index.html'), html);
    const buildIdentity = await buildVisualIdentity(scratch);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.evaluate(() => document.fonts.ready);
    const region = await collectVisualRegion(page,{id:'reward/button',selector:'#reward',buildIdentity,sampleMs:16,sampleCount:2});
    return {buildIdentity,observations:[region]};
  }
  const control = await capture(styled);
  const reference = {schema:'visual-reference/v1',regions:[{...control.observations[0],tolerance:{paletteDistance:8,borderRadius:1,borderWidth:1}}]};
  // Only numeric acceptance is tested here. A deterministic stub isolates it from the core Jev adapter.
  const judge = async ({questions}) => questions.map(() => 'match');
  const good = await checkVisualQuality({...control, reference,judge});
  assert.equal(good.status,'pass',JSON.stringify(good)); console.log('CONTROL: styled rendered button passes numeric checks (semantic judge stub)');
  const plain = styled.replace('border:4px solid #e6b85c;border-radius:22px','border:0 solid #e6b85c;border-radius:0px');
  const red = await checkVisualQuality({...await capture(plain),reference,judge});
  assert.equal(red.status,'fail'); assert.ok(red.failures.includes('reward/button: borderRadius treatment mismatch'));
  console.log('RED (rendered plain rectangle): '+JSON.stringify(red.failures));
  const green = await checkVisualQuality({...await capture(styled),reference,judge});
  assert.equal(green.status,'pass',JSON.stringify(green)); console.log('GREEN: restored styled rendered button passes numeric checks (semantic judge stub)');
  for (const [label, content, reason] of [
    ['palette drift', styled.replace('#8245c0','#00ff00'), 'palette distance'],
    ['font substitution', styled.replace('Arial','monospace'), 'actual font set mismatch'],
    ['failed art', styled.replace('Collect reward','Collect reward<img src="data:image/png;base64,broken">'), 'missing or failed art'],
  ]) {
    const result = await checkVisualQuality({...await capture(content),reference,judge});
    assert.equal(result.status,'fail',JSON.stringify(result)); assert.ok(result.failures.some(f => f.includes(reason)));
    console.log('RED ('+label+'): '+result.failures.join('; '));
  }
  const twoColor = '<div id="reward" style="width:100px;height:100px;background:linear-gradient(to right,#000 50%,#fff 50%)"></div>';
  const paletteControl = await capture(twoColor);
  const paletteReference = {schema:'visual-reference/v1',regions:[{...paletteControl.observations[0],tolerance:{paletteDistance:8,borderRadius:0,borderWidth:0}}]};
  const checkPalette = input => checkVisualQuality({...input,reference:paletteReference,judge});
  assert.equal((await checkPalette(paletteControl)).status,'pass');
  console.log('CONTROL: rendered two-color palette passes (semantic judge stub)');
  const collapsed = await checkPalette(await capture(twoColor.replace('linear-gradient(to right,#000 50%,#fff 50%)','#000')));
  assert.equal(collapsed.status,'fail',JSON.stringify(collapsed));
  assert.ok(collapsed.failures.some(f => f.includes('palette distance')));
  console.log('RED (rendered missing reference color): '+collapsed.failures.join('; '));
  assert.equal((await checkPalette(await capture(twoColor))).status,'pass');
  console.log('GREEN: restored rendered two-color palette passes (semantic judge stub)');
  await page.setContent('<canvas id="reward" width="64" height="64"></canvas>');
  await assert.rejects(collectVisualRegion(page,{id:'canvas',selector:'#reward',buildIdentity:control.buildIdentity}), /canvas needs the canvas recorder/);
  console.log('BLOCKED canvas without the canvas recorder');
  const unavailable = await checkVisualQuality({...control,reference});
  assert.equal(unavailable.status,'unverified'); console.log('BLOCKED without Jev: '+unavailable.failures.join('; '));
  // Same crop and collector: moving decoded video -> still video with moving effect -> moving video.
  async function videoCapture(moving, forge = false) {
    await page.setContent('<style>@keyframes spin{to{transform:rotate(360deg)}}#effect{animation:spin .2s linear infinite;display:inline-block}#region{width:128px;height:80px;background:#8245c0}</style><div id="region"><video id="mascot" width="64" height="64" muted loop></video><span id="effect">sparkle</span></div>');
    await page.evaluate(async ({moving,forge}) => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
      const ctx = canvas.getContext('2d');
      const stream = canvas.captureStream(20), recorder = new MediaRecorder(stream, {mimeType:'video/webm'}), chunks = [];
      recorder.ondataavailable = e => chunks.push(e.data);
      const stopped = new Promise(resolve => recorder.onstop = resolve); recorder.start();
      const started = performance.now(); let frame = 0;
      await new Promise(resolve => { function draw() {
        ctx.fillStyle = '#8245c0'; ctx.fillRect(0,0,64,64); ctx.fillStyle = '#e6b85c';
        ctx.fillRect(moving ? frame++ % 48 : 0,10,16,16);
        if(performance.now()-started > 800) resolve(); else requestAnimationFrame(draw);
      } draw(); });
      recorder.stop(); await stopped; stream.getTracks().forEach(t => t.stop());
      const video = document.querySelector('video'); video.src = URL.createObjectURL(new Blob(chunks,{type:'video/webm'})); await video.play();
      if (forge) {
        let n = 0;
        CanvasRenderingContext2D.prototype.getImageData = function() { const data = new Uint8ClampedArray(64*64*4); data.fill(++n); return {data}; };
      }
    }, {moving,forge});
    return collectVisualRegion(page,{id:'mascot',selector:'#region',buildIdentity:control.buildIdentity,mascot:'3d-video',sampleMs:120,sampleCount:3});
  }
  const moving = await videoCapture(true);
  const mascotReference = {schema:'visual-reference/v1',regions:[{...moving,tolerance:{paletteDistance:8,borderRadius:1,borderWidth:1}}]};
  const checkMascot = observations => checkVisualQuality({reference:mascotReference,observations:[observations],buildIdentity:control.buildIdentity,judge});
  assert.equal((await checkMascot(moving)).status,'pass'); console.log('CONTROL: moving decoded video passes numeric checks (semantic judge stub)');
  const still = await videoCapture(false, true);
  assert.ok(new Set(still.frames).size > 1, 'effect must change within the captured region');
  const staticResult = await checkMascot(still);
  assert.equal(staticResult.status,'fail',JSON.stringify(staticResult)); assert.ok(staticResult.failures.includes('mascot: static mascot'));
  console.log('RED (still-video mascot with moving effect inside crop and forged game canvas API): '+staticResult.failures.join('; '));
  const restored = await checkMascot(await videoCapture(true));
  assert.equal(restored.status,'pass',JSON.stringify(restored)); console.log('GREEN: restored moving video passes numeric checks (semantic judge stub)');
  await page.setContent('<button id="reward" style="width:200px;height:200px;border-radius:50%">Collect</button>');
  await assert.rejects(collectVisualRegion(page,{id:'percent',selector:'#reward',buildIdentity:control.buildIdentity}), /isolated visual measurement failed/);
  console.log('BLOCKED unsupported percent radius instead of treating percent as pixels');
  console.log('15 browser checks passed');
} finally {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
  await rm(scratch,{recursive:true,force:true});
}
