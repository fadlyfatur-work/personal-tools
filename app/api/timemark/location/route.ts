export async function POST(request: Request) {
  let body: { lat?: unknown; lon?: unknown }
  try { body = await request.json() } catch { return Response.json({ error: 'Koordinat tidak valid.' }, { status: 400 }) }
  if (!body || typeof body.lat !== 'number' || typeof body.lon !== 'number' || !Number.isFinite(body.lat) || !Number.isFinite(body.lon) || Math.abs(body.lat) > 90 || Math.abs(body.lon) > 180) {
    return Response.json({ error: 'Koordinat tidak valid.' }, { status: 400 })
  }
  const apiKey = process.env.GEOAPIFY_API_KEY
  if (!apiKey) return Response.json({ error: 'Geoapify belum dikonfigurasi pada server.' }, { status: 503 })
  const url = new URL('https://api.geoapify.com/v1/geocode/reverse')
  url.search = new URLSearchParams({ lat: String(body.lat), lon: String(body.lon), lang: 'id', format: 'json', limit: '1', apiKey }).toString()
  try {
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
    if (response.status === 401 || response.status === 403) return Response.json({ error: 'API key Geoapify pada server ditolak. Periksa key dan pembatasannya.' }, { status: 502 })
    if (response.status === 429) return Response.json({ error: 'Kuota Geoapify sedang terlampaui. Coba lagi nanti.' }, { status: 429 })
    if (!response.ok) return Response.json({ error: `Geoapify gagal merespons (HTTP ${response.status}).` }, { status: 502 })
    const data = await response.json()
    const location = data.results?.[0]
    if (location?.country_code !== 'id' || typeof location.formatted !== 'string' || !location.formatted.trim()) {
      return Response.json({ error: 'Alamat Indonesia tidak ditemukan untuk koordinat ini.' }, { status: 404 })
    }
    // The nearest place may be a shop or office. Its name would claim the photo was taken inside it, so keep only the address.
    const namedPlace = location.name && location.name !== location.street && location.address_line1 === location.name && typeof location.address_line2 === 'string' && location.address_line2.trim()
    const address = namedPlace ? location.address_line2 : location.formatted
    return Response.json({ address: address.slice(0, 400) }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    const message = error instanceof Error && error.name === 'TimeoutError' ? 'Koneksi ke Geoapify kehabisan waktu.' : 'Server tidak dapat menghubungi Geoapify.'
    return Response.json({ error: message }, { status: 502 })
  }
}
