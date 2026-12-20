// GPU frame-rate probe: node tools/perf.mjs <stage 0-3> <seconds> [w h] [touch]
import { spawn } from 'node:child_process';
const [stage = '0', secs = '40', W = '1920', H = '1080', touch = ''] = process.argv.slice(2);
const port = 9333 + +stage;
const ch = spawn('/opt/.devin/chrome/chrome/linux-156.0.8078.47/chrome-linux64/chrome', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=/tmp/perf-chrome-${stage}`, '--no-sandbox', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--autoplay-policy=no-user-gesture-required', '--mute-audio', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);
const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const errs = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description?.slice(0, 300)); };
const send = (method, params = {}) => new Promise((r) => { pend.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
await send('Runtime.enable'); await send('Page.enable');
if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: touch ? 3 : 1, mobile: !!touch });
if (process.env.THROTTLE) await send('Emulation.setCPUThrottlingRate', { rate: +process.env.THROTTLE });
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?dev=1' });
await sleep(4000);
console.log('GPU:', await ev(`(()=>{const g=document.createElement('canvas').getContext('webgl2');const e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e.UNMASKED_RENDERER_WEBGL)})()`));
await ev(`localStorage.setItem('bq_name','Perf');(async()=>{window.__f=[];let l=performance.now();const I=__bq.gfx.r.info;I.autoReset=false;const t=()=>{window.__i={calls:I.render.calls,triangles:I.render.triangles};I.reset();const n=performance.now();__f.push(n-l);l=n;requestAnimationFrame(t)};requestAnimationFrame(t);await __bq.start(${stage});})()`);
const extra = process.env.SETUP; if (extra) { await sleep(3000); console.log('setup:', await ev(extra)); }
for (let t = 0; t < +secs; t += 5) {
  await ev('__f.length=0'); await sleep(5000);
  const r = await ev(`(()=>{const f=__f.slice().sort((a,b)=>a-b),n=f.length,i=window.__i;return JSON.stringify({fps:+(1000/(f.reduce((a,b)=>a+b,0)/n)).toFixed(1),p50:+f[n>>1].toFixed(1),p99:+f[Math.floor(n*.99)].toFixed(1),max:+f[n-1].toFixed(1),calls:i.calls,tris:i.triangles,lvl:__bq.gfx.level,extra:(window.__probe?__probe():'')})})()`);
  console.log(`t=${t + 5}s`, r);
}
if (process.env.PROF) { await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 200 }); await send('Profiler.start'); await sleep(5000); const { profile } = await send('Profiler.stop');
  const self = new Map(), dt = profile.timeDeltas, byId = new Map(profile.nodes.map((n) => [n.id, n])); let tot = 0;
  profile.samples.forEach((id, i) => { const n = byId.get(id), k = n.callFrame.functionName + ':' + n.callFrame.lineNumber; self.set(k, (self.get(k) || 0) + dt[i]); tot += dt[i]; });
  console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, +process.env.PROF).map(([k, v]) => (v / tot * 100).toFixed(1) + '% ' + k).join('\n')); }
if (process.env.SHOT) { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); (await import('node:fs')).writeFileSync(process.env.SHOT, Buffer.from(s.data, 'base64')); }
console.log('errors:', errs.length, errs.slice(0, 3));
ws.close(); ch.kill();
