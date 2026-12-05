type Method = 'POST' | 'PUT' | 'PATCH' | 'DELETE'

// Send JSON to the server. If it says no, throw an Error carrying its message,
// e.g. "You can only edit your own posts", so the screen can show it as it is.
export async function sendJson<T>(method: Method, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    // Only say "this is JSON" when we are actually sending some
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    const data: { error?: string } | null = await res.json().catch(() => null)
    throw new Error(data?.error ?? `Something went wrong (error ${res.status})`)
  }
  // 204 means "done, nothing to send back", so there is no body to read
  return (res.status === 204 ? undefined : await res.json()) as T
}

export function postJson<T>(url: string, body?: unknown): Promise<T> {
  return sendJson<T>('POST', url, body)
}
