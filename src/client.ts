import type { PersistedState } from './types.js'

const API_URL = (process.env.TODO_TREE_API_URL ?? 'http://localhost:1337').replace(/\/$/, '')
const EMAIL = process.env.TODO_TREE_EMAIL ?? ''
const PASSWORD = process.env.TODO_TREE_PASSWORD ?? ''

if (!EMAIL || !PASSWORD) {
  process.stderr.write(
    'Warning: TODO_TREE_EMAIL and TODO_TREE_PASSWORD environment variables are not configured. Only dynamic client JWT authentication will be supported.\n',
  )
}

export class TodoTreeClient {
  private jwt: string | null = null

  async login(): Promise<void> {
    if (!EMAIL || !PASSWORD) {
      throw new Error(
        'Server-side authentication failed: email and password environment variables are not configured.',
      )
    }
    const res = await fetch(`${API_URL}/api/auth/local`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: EMAIL, password: PASSWORD }),
    })

    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Login failed (${res.status}): ${text}`)
    }

    const data = (await res.json()) as { jwt: string }
    this.jwt = data.jwt
  }

  private async authHeaders(dynamicJwt?: string): Promise<Record<string, string>> {
    let token = dynamicJwt
    if (!token) {
      if (!this.jwt) await this.login()
      token = this.jwt || ''
    }
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }
  }

  async getTree(dynamicJwt?: string): Promise<PersistedState> {
    const headers = await this.authHeaders(dynamicJwt)
    const res = await fetch(`${API_URL}/api/todo-trees/me`, { headers })

    if ((res.status === 401 || res.status === 403) && !dynamicJwt) {
      this.jwt = null
      const retryHeaders = await this.authHeaders()
      const retry = await fetch(`${API_URL}/api/todo-trees/me`, { headers: retryHeaders })
      if (!retry.ok) throw new Error(`Failed to fetch tree after re-auth (${retry.status})`)
      return this.parseTreeResponse(await retry.json())
    }

    if (!res.ok) throw new Error(`Failed to fetch tree (${res.status})`)
    return this.parseTreeResponse(await res.json())
  }

  async saveTree(state: PersistedState, dynamicJwt?: string): Promise<void> {
    const headers = await this.authHeaders(dynamicJwt)
    const res = await fetch(`${API_URL}/api/todo-trees/me`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        data: {
          content: state,
          lastSyncedUpdatedAtMs: state.serverUpdatedAtMs,
        },
      }),
    })

    if ((res.status === 401 || res.status === 403) && !dynamicJwt) {
      this.jwt = null
      const retryHeaders = await this.authHeaders()
      const retry = await fetch(`${API_URL}/api/todo-trees/me`, {
        method: 'PUT',
        headers: retryHeaders,
        body: JSON.stringify({
          data: {
            content: state,
            lastSyncedUpdatedAtMs: state.serverUpdatedAtMs,
          },
        }),
      })
      if (!retry.ok) throw new Error(`Failed to save tree after re-auth (${retry.status})`)
      return
    }

    if (!res.ok) throw new Error(`Failed to save tree (${res.status})`)
  }

  private parseTreeResponse(body: unknown): PersistedState {
    const data = (body as Record<string, unknown>)?.data as Record<string, unknown> | undefined

    const content =
      (data?.attributes as Record<string, unknown> | undefined)?.content ??
      data?.content

    const empty: PersistedState = { tree: [], zoom: [], view: 'tree', suggestionHides: {} }

    if (!content || typeof content !== 'object') return empty

    const c = content as Partial<PersistedState>
    return {
      tree: Array.isArray(c.tree) ? c.tree : [],
      zoom: Array.isArray(c.zoom) ? c.zoom : [],
      view: c.view === 'harvest' ? 'harvest' : 'tree',
      suggestionHides: c.suggestionHides ?? {},
      localUpdatedAtMs: c.localUpdatedAtMs,
      lastSyncedFingerprint: c.lastSyncedFingerprint,
      lastSyncedUserId: c.lastSyncedUserId,
      serverUpdatedAtMs: c.serverUpdatedAtMs,
    }
  }
}
