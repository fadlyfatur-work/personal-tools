const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const source = fs.readFileSync('app/timemark/render.ts', 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const scope = { exports: {} }
vm.runInNewContext(compiled, scope)
const { draw, dimensions } = scope.exports
const photo = { naturalWidth: 1200, naturalHeight: 1600 }
const settings = { date: '2026-09-29', time: '09:02', address: 'Alamat pengujian '.repeat(20), id: 'TEST-001', language: 'id-ID', scale: 100, x: 0, y: 100, logoSize: 10, logoX: 0, logoY: 0, accent: '#ffc800', text: '#ffffff', opacity: 95, vertical: true, hour12: false }
const texts = []
const rects = []
const context = new Proxy({ measureText: text => ({ width: text.length * 22 }), fillText: (...args) => texts.push(args), fillRect: (...args) => rects.push([context.fillStyle, ...args]) }, { get: (target, key) => key in target ? target[key] : () => {} })
const canvas = { getContext: () => context }
assert.deepEqual(Array.from(dimensions(photo, 90)), [1600, 1200])
draw(canvas, photo, null, 0, settings)
assert.equal(canvas.width, 1200)
assert.equal(canvas.height, 1600)
assert.ok(texts.some(([text]) => text === '09:02'))
assert.ok(texts.some(([text]) => text === 'ID Foto: TEST-001'))
assert.ok(texts.every(([, x, y, max]) => Number.isFinite(x) && Number.isFinite(y) && max > 0))
texts.length = 0
draw(canvas, photo, photo, 90, { ...settings, hour12: true }, false, 800)
assert.equal(canvas.width, 800)
assert.equal(canvas.height, 600)
assert.ok(texts.some(([text]) => text === '9:02 AM'))
texts.length = 0
draw(canvas, photo, null, 0, settings, true)
assert.equal(texts.length, 0)
const strip = { ...settings, style: 'strip' }
texts.length = 0
draw(canvas, photo, null, 0, strip)
assert.equal(canvas.width, 1200)
assert.ok(canvas.height > 1600 && canvas.height < 2200, 'Strip style adds a band below the photo instead of covering it')
const stripHeight = canvas.height - 1600
assert.ok(texts.some(([text]) => text === '09:02'))
assert.ok(texts.some(([text]) => text === 'ID TEST-001'))
assert.ok(texts.some(([text]) => text === 'Dicap oleh Timemark'))
assert.ok(!texts.some(([text]) => text.includes('diisi pengguna')), 'No user-filled disclaimer in the band')
assert.ok(texts.every(([, x, y, max]) => Number.isFinite(x) && Number.isFinite(y) && max > 0))
// The rotated side code is drawn at the origin of its own transform, so it is excluded here.
assert.ok(texts.filter(([text]) => text !== 'TEST-001').every(([, , y]) => y > 0 && y <= canvas.height), 'Strip text stays inside the canvas')
assert.ok(texts.filter(([text]) => text.startsWith('Alamat')).every(([, , y]) => y > 1600), 'Address lines sit in the band')
texts.length = 0
draw(canvas, photo, null, 0, { ...strip, address: 'Jakarta' })
assert.ok(canvas.height - 1600 < stripHeight, 'A shorter address gives a shorter band')
texts.length = 0
draw(canvas, photo, null, 0, strip, true)
assert.equal(canvas.height, 1600, 'Original view has no band')
assert.equal(texts.length, 0)
draw(canvas, photo, null, 0, strip, false, 800)
assert.equal(canvas.height, 800, 'Preview scaling includes the band')
assert.ok(canvas.width < 600)
draw(canvas, photo, null, 90, { ...strip, hour12: true })
assert.equal(canvas.width, 1600)
assert.ok(canvas.height > 1200)
// Strip transparency: 0 keeps the solid band below the photo; above 0 the band overlays the photo bottom.
rects.length = 0
draw(canvas, photo, null, 0, { ...strip, stripTransparency: 0 })
assert.ok(rects.some(([style, , y]) => style === '#15191d' && y === 1600), 'Solid band starts under the photo')
rects.length = 0; texts.length = 0
draw(canvas, photo, null, 0, { ...strip, stripTransparency: 40 })
assert.equal(canvas.height, 1600, 'A see-through band does not add height')
const overlay = rects.find(([style]) => style === 'rgba(21,25,29,0.6)')
assert.ok(overlay, 'Band fill uses the requested opacity')
assert.ok(overlay[2] < 1600 && Math.abs(overlay[2] + overlay[4] - 1600) < 0.01, 'Band sits on the bottom edge of the photo')
assert.ok(texts.filter(([text]) => text.startsWith('Alamat')).every(([, , y]) => y > overlay[2] && y < 1600), 'Address lines sit inside the overlay band')
rects.length = 0
draw(canvas, photo, null, 0, { ...strip, stripTransparency: 50, address: 'Alamat pengujian '.repeat(40) })
assert.ok(rects.find(([style]) => style === 'rgba(21,25,29,0.5)')[4] <= 1600 * .6 + 0.01, 'An overlay band never covers more than 60% of the photo')
draw(canvas, photo, null, 0, { ...strip, stripTransparency: 40 }, true)
assert.equal(canvas.height, 1600)
console.log('Timemark: portrait, landscape, preview scaling, original view, ID, 12-hour, and strip style rendering passed.')
