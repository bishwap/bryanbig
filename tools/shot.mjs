// node tools/shot.mjs <url> <out.jpg> [w h] [waitMs] [js]
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const [url, out, W = '1600', H = '900', wait = '5000', js = ''] = process.argv.slice(2);
const port = 9400 + Math.floor(Math.random() * 500);
const ch = spawn('/opt/.devin/chrome/chrome/linux-156.0.8078.47/chrome-linux64/chrome', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=/tmp/shot-chrome-${port}`, '--no-sandbox', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2000);
const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') console.log('ERR', d.params.exceptionDetails.exception?.description?.slice(0, 300)); };
const send = (method, params = {}) => new Promise((r) => { pend.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url }); await sleep(+wait);
if (js) { const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true }); console.log(JSON.stringify(r.result?.value)); await sleep(1500); }
const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); writeFileSync(out, Buffer.from(s.data, 'base64'));
ws.close(); ch.kill();
