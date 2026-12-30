import { build } from 'vite'
import { resolve } from 'node:path'
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
const outDir = resolve('.tmp/pages/MafiaHost')
await build({
  root: 'client',
  mode: 'pages',
  base: '/MafiaHost/',
  build: { outDir, emptyOutDir: true, sourcemap: false },
})
const html = readFileSync(outDir + '/index.html', 'utf8')
mkdirSync(outDir + '/demo')
writeFileSync(
  outDir + '/demo/index.html',
  html.replace(
    '<title>Мафія</title>',
    '<meta name="robots" content="noindex,follow"><meta name="referrer" content="no-referrer"><title>Демо гри · Мафія</title>',
  ),
)
rmSync(outDir + '/index.html')
writeFileSync(outDir + '/sounds.json', '[]')
