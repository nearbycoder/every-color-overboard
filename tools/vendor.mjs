// Self-host Three.js as one minified module.
import { build } from 'esbuild'
import { copyFileSync } from 'node:fs'
await build({
  stdin: { contents: "export * from 'three'", resolveDir: process.cwd() },
  bundle: true, minify: true, format: 'esm', legalComments: 'inline', outfile: 'docs/play/vendor/three.js'
})
copyFileSync('node_modules/three/LICENSE', 'docs/play/vendor/three.LICENSE.txt')
