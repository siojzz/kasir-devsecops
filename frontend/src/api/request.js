// Helper API untuk halaman milik siojzz; cookie sesi dikirim pada origin yang sama.
export async function apiRequest(path, { method = 'GET', body, csrfToken, signal } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (csrfToken) headers['x-csrf-token'] = csrfToken
  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
    signal,
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(result?.message || `Permintaan gagal (HTTP ${response.status})`)
  }
  return result
}
