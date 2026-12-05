// Send JSON with POST. If the server says no, throw an Error carrying its message,
// e.g. "Wrong username or password", so the screen can show it as it is.
export async function postJson<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const data: { error?: string } | null = await res.json().catch(() => null)
    throw new Error(data?.error ?? `Something went wrong (error ${res.status})`)
  }
  // 204 means "done, nothing to send back", so there is no body to read
  return (res.status === 204 ? undefined : await res.json()) as T
}
