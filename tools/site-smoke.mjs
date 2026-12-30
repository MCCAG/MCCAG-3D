// Test the exact ZIP intended for Nginx, in memory and on loopback only.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'three/examples/jsm/libs/fflate.module.js'
import assert from 'node:assert/strict'
import pkg from '../package.json' with { type: 'json' }

const archive = await readFile('release/MCCAG-3D-v' + pkg.version + '-site.zip')
const files = unzipSync(archive)
assert.equal(Object.keys(files).length, 10)
const types = {
  html: 'text/html; charset=utf-8',
  js: 'application/javascript',
  css: 'text/css',
  png: 'image/png',
  ttf: 'font/ttf',
  webp: 'image/webp',
  txt: 'text/plain; charset=utf-8',
}
const served = new Set()
const server = createServer((req, res) => {
  const name = req.url === '/' ? 'index.html' : req.url.slice(1)
  if (!Object.hasOwn(files, name)) return res.writeHead(404).end()
  served.add(name)
  res
    .writeHead(200, {
      'Content-Type': types[name.split('.').at(-1)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    })
    .end(files[name])
})
await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok))
try {
  process.env.MCCAG_TEST_URL = 'http://127.0.0.1:' + server.address().port + '/'
  const sceneOnly = process.argv.includes('--scene')
  if (!sceneOnly) {
    await import('./context-smoke.mjs')
    await import('./studio-smoke.mjs')
    await import('./smoke.mjs')
    await import('./camera-smoke.mjs')
    await import('./native-smoke.mjs')
  }
  await import('./creation-smoke.mjs')
  assert.ok(served.has('index.html'))
  if (!sceneOnly) {
    for (const file of ['Items.png', 'EquipmentIcons.png', 'Equipment.png', 'wardrobe.webp'])
      assert.ok(served.has(file), file + ' should be loaded from the archive')
  }
  console.log(sceneOnly ? '通过 · 部署包场景与摄影' : '通过 · 静态部署包及按需加载资源')
} finally {
  server.close()
}
