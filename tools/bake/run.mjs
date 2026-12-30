// Hornea los cuatro castillos: npm run bake
import { createServer } from 'node:http'; import { readFile, writeFile, mkdir } from 'node:fs/promises'; import { gzipSync } from 'node:zlib'; import { createRequire } from 'node:module'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const require = createRequire(import.meta.url), { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const js = (await build({ entryPoints: [root + '/tools/bake/bake.js'], bundle: true, write: false, format: 'iife' })).outputFiles[0].text;
const srv = createServer(async (q, r) => { if (q.url === '/') { r.setHeader('content-type', 'text/html'); return r.end('<!doctype html><meta charset=utf-8><script>' + js.replaceAll('</script', '<\\/script') + '</script>'); } if (!/^\/textures\/\w+\.webp$/.test(q.url)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', 'image/webp'); r.end(await readFile(root + q.url)); }).listen(0, '127.0.0.1'); await new Promise((r) => srv.on('listening', r));
await mkdir(root + '/castillos', { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await Promise.all((process.argv[2] ? [process.argv[2]] : ['silvanis', 'borealis', 'solaris', 'ignis']).map(async (id) => {
  const p = await b.newPage(); p.on('pageerror', (e) => console.log(id, e.message)); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction('window.ready');
  const o = await p.evaluate((i) => window.bake(i), id), head = Buffer.from(JSON.stringify(o.meta)), pad = Buffer.alloc((4 - (head.length % 4)) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad.length);
  const z = gzipSync(Buffer.concat([len, head, pad, Buffer.from(o.bin, 'base64')]), { level: 9 }); await writeFile(`${root}/castillos/${id}.bin`, z); const t = Buffer.from(o.tex, 'base64'); await writeFile(`${root}/castillos/${id}.webp`, t);
  console.log(id, JSON.stringify(o.stats), 'bin KB', z.length >> 10, 'tex KB', t.length >> 10);
}));
await b.close(); srv.close();
