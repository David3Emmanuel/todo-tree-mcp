import type { PersistedState } from './types.js'

const API_URL = (process.env.TODO_TREE_API_URL ?? 'http://localhost:1337').replace(/\/$/, '')
const STATIC_TOKEN = process.env.TODO_TREE_TOKEN ?? ''

if (!STATIC_TOKEN) {
  process.stderr.write(
    'Warning: TODO_TREE_TOKEN environment variable is not configured. Only dynamic client-provided authentication will be supported.\n',
  )
}

export class TodoTreeClient {
  private authHeaders(dynamicJwt?: string): Record<string, string> {
    const token = dynamicJwt || STATIC_TOKEN
    if (!token) {
      throw new Error(
        'Authentication failed: No token provided. Please authenticate via the web portal or provide a TODO_TREE_TOKEN environment variable.',
      )
    }
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }
  }

  async getTree(dynamicJwt?: string): Promise<PersistedState> {
    const headers = this.authHeaders(dynamicJwt)
    const res = await fetch(`${API_URL}/api/todo-trees/me`, { headers })

    if (!res.ok) throw new Error(`Failed to fetch tree (${res.status})`)
    return this.parseTreeResponse(await res.json())
  }

  async saveTree(state: PersistedState, dynamicJwt?: string): Promise<void> {
    const headers = this.authHeaders(dynamicJwt)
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
