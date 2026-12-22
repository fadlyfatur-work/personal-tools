const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
function load(path, globals) {
  const scope = { exports: {}, ...globals }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, scope)
  return scope.exports
}
async function main() {
  const env = {}
  let calls = 0
  let providerStatus = 200
  let place = { country_code: 'id', formatted: 'Jakarta, Indonesia' }
  const route = load('app/api/timemark/location/route.ts', { URL, URLSearchParams, Response, AbortSignal, process: { env }, fetch: async url => {
    calls++
    assert.equal(url.pathname, '/v1/geocode/reverse')
    assert.equal(url.searchParams.get('lat'), '-6.2')
    assert.equal(url.searchParams.get('limit'), '1')
    if (providerStatus !== 200) return new Response('', { status: providerStatus })
    return Response.json({ results: [place] })
  } })
  const request = body => new Request('http://localhost/api/timemark/location', { method: 'POST', body: JSON.stringify(body) })
  assert.equal((await route.POST(request(null))).status, 400)
  assert.equal((await route.POST(request({ lat: 91, lon: 0 }))).status, 400)
  assert.equal(calls, 0)
  assert.equal((await route.POST(request({ lat: -6.2, lon: 106.8 }))).status, 503)
  env.GEOAPIFY_API_KEY = 'test-only'
  const response = await route.POST(request({ lat: -6.2, lon: 106.8 }))
  assert.equal((await response.json()).address, 'Jakarta, Indonesia')
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  place = { country_code: 'id', name: 'Victory Computer', street: 'Jalan HB Jassin', address_line1: 'Victory Computer', address_line2: 'Jalan HB Jassin, Gorontalo 96115, Indonesia', formatted: 'Victory Computer, Jalan HB Jassin, Gorontalo 96115, Indonesia' }
  assert.equal((await (await route.POST(request({ lat: -6.2, lon: 106.8 }))).json()).address, 'Jalan HB Jassin, Gorontalo 96115, Indonesia', 'A nearby shop name must not become part of the address')
  place = { country_code: 'id', name: 'Jalan HB Jassin', street: 'Jalan HB Jassin', address_line1: 'Jalan HB Jassin', address_line2: 'Gorontalo 96115, Indonesia', formatted: 'Jalan HB Jassin, Gorontalo 96115, Indonesia' }
  assert.equal((await (await route.POST(request({ lat: -6.2, lon: 106.8 }))).json()).address, 'Jalan HB Jassin, Gorontalo 96115, Indonesia', 'A street result keeps its street name')
  providerStatus = 403
  assert.match((await (await route.POST(request({ lat: -6.2, lon: 106.8 }))).json()).error, /key Geoapify/)
  providerStatus = 429
  assert.equal((await route.POST(request({ lat: -6.2, lon: 106.8 }))).status, 429)

  let effect, resolveStream, stopped = 0, played = 0
  const listeners = {}
  const video = { videoWidth: 640, videoHeight: 480, play: async () => { played++ }, addEventListener: (name, callback) => { listeners[name] = callback }, removeEventListener: name => { delete listeners[name] } }
  const jsx = (type, props) => ({ type, props })
  let captured
  const cameraModule = load('app/timemark/camera.tsx', { File, document: { createElement: () => ({ getContext: () => ({ drawImage: () => {} }), toBlob: callback => callback(new Blob(['test'], { type: 'image/jpeg' })) }) }, navigator: { mediaDevices: { getUserMedia: constraints => { assert.equal(constraints.video.aspectRatio.ideal, 9 / 16); return new Promise(resolve => { resolveStream = resolve }) } } }, DOMException, require: name => name === 'react' ? {
    useRef: () => ({ current: video }), useState: initial => [initial, () => {}], useEffect: callback => { effect = callback },
  } : name === 'react/jsx-runtime' ? { jsx, jsxs: jsx } : { default: {} } })
  assert.equal(cameraModule.cameraVideoConstraints(true, 'user').aspectRatio.ideal, 9 / 16)
  assert.equal(cameraModule.cameraVideoConstraints(false, 'environment').aspectRatio.ideal, 16 / 9)
  assert.equal(cameraModule.cameraVideoConstraints(false, 'environment').width.ideal, 1920)
  const Camera = cameraModule.default
  const tree = Camera({ onCapture: async file => { captured = file }, onClose: () => {} })
  function find(node, predicate) {
    if (!node || typeof node !== 'object') return
    if (predicate(node)) return node
    for (const child of [node.props?.children].flat(Infinity)) { const result = find(child, predicate); if (result) return result }
  }
  await find(tree, node => node.type === 'button' && node.props.children === 'Ambil foto').props.onClick()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(captured.type, 'image/jpeg')
  const cleanup = effect()
  cleanup()
  resolveStream({ getTracks: () => [{ stop: () => stopped++ }], getVideoTracks: () => [] })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(stopped, 1, 'Late camera permission must not leave the camera running')
  assert.equal(played, 0)
  const cleanupActive = effect()
  resolveStream({ getTracks: () => [{ stop: () => stopped++ }], getVideoTracks: () => [] })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(played, 1)
  cleanupActive()
  assert.equal(stopped, 2, 'Closing the camera must stop its tracks')

  assert.equal(cameraModule.orientationMismatch(1920, 1080, true), true)
  assert.equal(cameraModule.orientationMismatch(1080, 1920, true), false)
  assert.equal(cameraModule.orientationMismatch(1920, 1080, false), false)
  assert.equal(cameraModule.orientationMismatch(0, 0, true), false, 'Unknown stream size is not a mismatch')
  assert.deepEqual({ ...cameraModule.coverCrop(1920, 1080, 300, 600) }, { sx: 690, sy: 0, sw: 540, sh: 1080 })
  assert.deepEqual({ ...cameraModule.coverCrop(1080, 1920, 600, 300) }, { sx: 0, sy: 690, sw: 1080, sh: 540 })
  assert.deepEqual({ ...cameraModule.coverCrop(1920, 1080, 0, 0) }, { sx: 0, sy: 0, sw: 1920, sh: 1080 })

  // A phone that answers a portrait request with a landscape stream gets one retry with swapped sizes.
  video.videoWidth = 1920; video.videoHeight = 1080
  const applied = []
  const rotatingTrack = { stop: () => stopped++, applyConstraints: async constraints => {
    applied.push(constraints); video.videoWidth = 1080; video.videoHeight = 1920; listeners.resize?.()
  } }
  const cleanupRotated = effect()
  resolveStream({ getTracks: () => [rotatingTrack], getVideoTracks: () => [rotatingTrack] })
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(applied.length, 1, 'A landscape stream in portrait must be retried once')
  assert.equal(applied[0].width.ideal, 1920)
  assert.equal(applied[0].height.ideal, 1080)
  cleanupRotated()
  assert.equal(listeners.resize, undefined, 'Closing the camera must remove its resize listener')

  // A stream whose size cannot be changed must not throw; the preview falls back to cover.
  video.videoWidth = 1920; video.videoHeight = 1080
  const cleanupPlain = effect()
  resolveStream({ getTracks: () => [{ stop: () => stopped++ }], getVideoTracks: () => [] })
  await new Promise(resolve => setTimeout(resolve, 20))
  cleanupPlain()
  let locationCallback, changes = []
  let reverseFails = false
  const LocationInput = load('app/timemark/location-input.tsx', { navigator: { geolocation: { getCurrentPosition: success => { locationCallback = success } } }, window: { isSecureContext: true }, AbortController, fetch: async () => reverseFails ? Response.json({ error: 'Geoapify gagal' }, { status: 502 }) : Response.json({ address: 'Jakarta, Indonesia' }), require: name => name === 'react' ? {
    useRef: initial => ({ current: initial }), useState: initial => [initial, () => {}], useId: () => 'location-test', useEffect: () => {},
  } : name === 'react/jsx-runtime' ? { jsx, jsxs: jsx } : name === './location-cache' ? { normalizeQuery: value => value.trim() } : { default: {} } }).default
  const locationTree = LocationInput({ value: '', disabled: false, onChange: value => changes.push(value) })
  const locate = find(locationTree, node => node.type === 'button' && node.props.children === 'Gunakan lokasi perangkat').props.onClick
  locate()
  await locationCallback({ coords: { latitude: -6.2, longitude: 106.8, accuracy: 20 } })
  assert.equal(changes.at(-1), 'Jakarta, Indonesia')
  locate()
  find(locationTree, node => node.type === 'input').props.onChange({ target: { value: 'Alamat manual' } })
  await locationCallback({ coords: { latitude: -6.2, longitude: 106.8, accuracy: 20 } })
  assert.equal(changes.at(-1), 'Alamat manual', 'Late device location must not overwrite manual edits')
  reverseFails = true
  locate()
  await locationCallback({ coords: { latitude: -6.2, longitude: 106.8, accuracy: 20 } })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(changes.at(-1), 'Alamat manual', 'A failed reverse lookup must not replace the address with coordinates')
  console.log('Device tests passed: reverse lookup, validation, camera capture/cleanup, device location, and preserving manual edits.')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
