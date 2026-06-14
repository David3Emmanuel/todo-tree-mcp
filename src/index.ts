import { createServer } from 'http'
import { AsyncLocalStorage } from 'async_hooks'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js'
import { z } from 'zod'
import { TodoTreeClient } from './client.js'
import { findNode, formatTreeText, makeNode, moveN, rem, toggleTree, upd } from './ops.js'
import { INDEX_HTML } from './html.js'

export const sessionContextStore = new AsyncLocalStorage<{ jwt: string }>()

const client = new TodoTreeClient()

const server = new McpServer({
  name: 'todo-tree',
  version: '1.0.0',
})

server.tool('get_tree', 'Read the full task tree', {}, async () => {
  const jwt = sessionContextStore.getStore()?.jwt
  const state = await client.getTree(jwt)
  const text = state.tree.length ? formatTreeText(state.tree) : '(no tasks yet)'
  return { content: [{ type: 'text', text }] }
})

server.tool(
  'add_task',
  'Add a new task. Optionally specify a parent_id to nest it under an existing task.',
  {
    text: z.string().min(1).describe('Task text'),
    parent_id: z.string().optional().describe('ID of the parent task (omit for root-level)'),
    due_date: z.string().optional().describe('Due date in YYYY-MM-DD format'),
  },
  async ({ text, parent_id, due_date }) => {
    const jwt = sessionContextStore.getStore()?.jwt
    const state = await client.getTree(jwt)
    const node = makeNode(state.tree, text)
    node.text = text
    if (due_date) node.dueDate = due_date

    if (parent_id) {
      const parent = findNode(state.tree, parent_id)
      if (!parent) {
        return { content: [{ type: 'text', text: `Error: no task found with id "${parent_id}"` }], isError: true }
      }
      state.tree = upd(state.tree, parent_id, (t) => {
        t.children.push(node)
        t.collapsed = false
      })
    } else {
      state.tree = [...state.tree, node]
    }

    await client.saveTree(state, jwt)
    return { content: [{ type: 'text', text: `Created task [${node.id}]: ${text}` }] }
  },
)

server.tool(
  'delete_task',
  'Permanently delete a task and all its children',
  { id: z.string().describe('ID of the task to delete') },
  async ({ id }) => {
    const jwt = sessionContextStore.getStore()?.jwt
    const state = await client.getTree(jwt)
    if (!findNode(state.tree, id)) {
      return { content: [{ type: 'text', text: `Error: no task found with id "${id}"` }], isError: true }
    }
    state.tree = rem(state.tree, id)
    await client.saveTree(state, jwt)
    return { content: [{ type: 'text', text: `Deleted task [${id}]` }] }
  },
)

server.tool(
  'complete_task',
  'Mark a task (and all its children) as complete or incomplete',
  {
    id: z.string().describe('ID of the task'),
    completed: z.boolean().default(true).describe('true to complete, false to uncomplete'),
  },
  async ({ id, completed }) => {
    const jwt = sessionContextStore.getStore()?.jwt
    const state = await client.getTree(jwt)
    const node = findNode(state.tree, id)
    if (!node) {
      return { content: [{ type: 'text', text: `Error: no task found with id "${id}"` }], isError: true }
    }

    const alreadyDone = node.completed
    if (alreadyDone !== completed) {
      state.tree = toggleTree(state.tree, id)
    }

    await client.saveTree(state, jwt)
    const label = completed ? 'complete' : 'incomplete'
    return { content: [{ type: 'text', text: `Marked [${id}] as ${label}` }] }
  },
)

server.tool(
  'set_due_date',
  'Set or clear the due date on a task',
  {
    id: z.string().describe('ID of the task'),
    due_date: z.string().describe('Due date in YYYY-MM-DD format, or empty string to clear'),
  },
  async ({ id, due_date }) => {
    const jwt = sessionContextStore.getStore()?.jwt
    const state = await client.getTree(jwt)
    if (!findNode(state.tree, id)) {
      return { content: [{ type: 'text', text: `Error: no task found with id "${id}"` }], isError: true }
    }

    state.tree = upd(state.tree, id, (t) => {
      t.dueDate = due_date || undefined
    })

    await client.saveTree(state, jwt)
    const msg = due_date
      ? `Set due date on [${id}] to ${due_date}`
      : `Cleared due date on [${id}]`
    return { content: [{ type: 'text', text: msg }] }
  },
)

server.tool(
  'move_task',
  'Move a task to a different position in the tree',
  {
    id: z.string().describe('ID of the task to move'),
    target_id: z.string().describe('ID of the reference task'),
    position: z
      .enum(['before', 'after', 'inside'])
      .describe('"before" or "after" places it as a sibling; "inside" makes it a child'),
  },
  async ({ id, target_id, position }) => {
    const jwt = sessionContextStore.getStore()?.jwt
    const state = await client.getTree(jwt)
    if (!findNode(state.tree, id)) {
      return { content: [{ type: 'text', text: `Error: no task found with id "${id}"` }], isError: true }
    }
    if (!findNode(state.tree, target_id)) {
      return { content: [{ type: 'text', text: `Error: no task found with id "${target_id}"` }], isError: true }
    }

    state.tree = moveN(state.tree, id, target_id, position)
    await client.saveTree(state, jwt)
    return { content: [{ type: 'text', text: `Moved [${id}] ${position} [${target_id}]` }] }
  },
)

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : null

if (PORT) {
  const activeTransports = new Map<string, { transport: SSEServerTransport; jwt: string }>()

  const httpServer = createServer(async (req, res) => {
    // Enable CORS
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Goog-Api-Key')

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    // Serve interactive login page
    if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html' })
      res.end(INDEX_HTML)
      return
    }

    // Handle authentication API
    if (req.method === 'POST' && req.url === '/api/login') {
      let body = ''
      req.on('data', chunk => {
        body += chunk.toString()
      })
      req.on('end', async () => {
        try {
          const { email, password } = JSON.parse(body)
          if (!email || !password) {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'Email and password are required' }))
            return
          }
          const API_URL = (process.env.TODO_TREE_API_URL ?? 'http://localhost:1337').replace(/\/$/, '')
          const strapiRes = await fetch(`${API_URL}/api/auth/local`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier: email, password }),
          })
          if (!strapiRes.ok) {
            res.writeHead(401, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'Invalid email or password' }))
            return
          }
          const data = await strapiRes.json()
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(data))
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Internal server error' }))
        }
      })
      return
    }

    if (req.method === 'GET' && req.url && req.url.startsWith('/sse')) {
      const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
      const queryToken = urlObj.searchParams.get('token')
      const authHeader = (req.headers.authorization || req.headers['x-goog-api-key'] || '') as string
      const headerToken = authHeader.startsWith('Bearer ') ? authHeader.substring(7) : authHeader
      const jwt = queryToken || headerToken || ''

      const transport = new SSEServerTransport('/messages', res)
      activeTransports.set(transport.sessionId, { transport, jwt })

      res.on('close', () => {
        activeTransports.delete(transport.sessionId)
      })

      await server.connect(transport)
      return
    }

    if (req.method === 'POST' && req.url && req.url.startsWith('/messages')) {
      const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
      const sessionId = urlObj.searchParams.get('sessionId')

      const session = sessionId ? activeTransports.get(sessionId) : null
      if (!session) {
        res.writeHead(400, { 'Content-Type': 'text/plain' })
        res.end('Session not found or expired')
        return
      }

      // Extract JWT from request headers (support standard Authorization or custom X-Goog-Api-Key)
      const authHeader = (req.headers.authorization || req.headers['x-goog-api-key'] || '') as string
      const headerToken = authHeader.startsWith('Bearer ') ? authHeader.substring(7) : authHeader
      const jwt = headerToken || session.jwt

      let body = ''
      req.on('data', chunk => {
        body += chunk.toString()
      })
      req.on('end', async () => {
        try {
          const parsedBody = JSON.parse(body)
          await sessionContextStore.run({ jwt }, async () => {
            await session.transport.handlePostMessage(req, res, parsedBody)
          })
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Invalid JSON body' }))
        }
      })
      return
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('Not Found')
  })

  httpServer.listen(PORT, () => {
    process.stderr.write(`MCP Server running in SSE mode on port ${PORT}\n`)
  })
} else {
  const transport = new StdioServerTransport()
  await server.connect(transport)
}
