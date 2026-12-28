// Prints as pictures: thumbnails for the interface, and large files to keep.
import * as THREE from '../vendor/three.js'
import { el, linear } from './text.js'

export class MarbleImage {
  constructor(press) { this.press = press }
  pixels(floats, count, w, h) {
    const { press } = this, t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); press.pull(t, 0, floats, count, w > 1000 ? 6 : 10)
    const raw = new Uint8Array(w * h * 4); press.renderer.readRenderTargetPixels(t, 0, 0, w, h, raw); t.dispose()
    const out = new Uint8ClampedArray(w * h * 4), curve = Uint8Array.from({ length: 256 }, (_, i) => linear((i / 255) ** 2)), paper = [0.86, 0.82, 0.74]
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = ((h - 1 - y) * w + x) * 4, b = (y * w + x) * 4, k = Math.min(1, Math.max(0, (raw[a + 3] / 255 - 0.06) / 0.34)), shine = raw[a + 3] > 200 ? 1 + 0.22 * Math.sin(x * 0.021 * 1500 / w + y * 0.034 * 1000 / h) : 1; for (let c = 0; c < 3; c++) out[b + c] = k > 0.99 && shine === 1 ? curve[raw[a + c]] : linear((raw[a + c] / 255) ** 2 * shine * k + paper[c] * (1 - k)); out[b + 3] = 255 }
    return new ImageData(out, w, h)
  }
  canvas(floats, count, w, h) { const c = el('canvas', { width: w, height: h }); c.getContext('2d').putImageData(this.pixels(floats, count, w, h), 0, 0); return c }
  save(floats, count, name) { const c = this.canvas(floats, count, 3000, 2000); c.toBlob(b => this.download(b, name.toLowerCase().replace(/[^a-z]+/g, '-') + '.png'), 'image/png') }
  download(blob, name) { const a = el('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
}
