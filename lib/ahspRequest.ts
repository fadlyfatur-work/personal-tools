// Browser network and parse errors are worded in English; swap them for Indonesian messages.
export async function requestAhsp(url: string, init: RequestInit | undefined, fallback: string) {
  let response: Response
  try { response = await fetch(url, init) }
  catch (error) {
    if (init?.signal?.aborted) throw error
    throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet, lalu coba lagi.')
  }
  try { return { response, body: await response.json() } }
  catch (error) {
    if (init?.signal?.aborted) throw error
    throw new Error(fallback)
  }
}
