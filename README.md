# todo-tree MCP Server

Exposes your todo-tree task list as MCP tools so any MCP-compatible AI client (Claude Desktop, etc.) can read and manage your tasks.

## Setup

```bash
cd mcp-server
npm install
npm run build
```

## Configuration

Add to your Claude Desktop config (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "todo-tree": {
      "command": "node",
      "args": ["C:\\Users\\davei\\Desktop\\todo-tree\\mcp-server\\dist\\index.js"],
      "env": {
        "TODO_TREE_API_URL": "https://todo-tree-backend-production.up.railway.app",
        "TODO_TREE_EMAIL": "you@email.com",
        "TODO_TREE_PASSWORD": "yourpassword"
      }
    }
  }
}
```

### Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `TODO_TREE_API_URL` | Yes | Base URL of the Strapi backend |
| `TODO_TREE_EMAIL` | Yes | Your account email |
| `TODO_TREE_PASSWORD` | Yes | Your account password |

The server logs in automatically and re-authenticates if the token expires.

## Development

Run without a build step using `tsx`:

```bash
TODO_TREE_API_URL=... TODO_TREE_EMAIL=... TODO_TREE_PASSWORD=... npm run dev
```

Or point Claude Desktop at the source directly:

```json
{
  "command": "npx",
  "args": ["tsx", "C:\\Users\\davei\\Desktop\\todo-tree\\mcp-server\\src\\index.ts"],
  "env": { ... }
}
```

Test interactively with the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector tsx src/index.ts
```

## Tools

### `get_tree`
Returns the full task tree as indented text. Each line shows the task ID in brackets, completion status, due date, and child progress. Use the IDs in subsequent tool calls.

```
[work] 📁 Work
  [finish-report] ✅ Finish report
  [review-pr] ⬜ Review PR — Due: Today
[buy-groceries] ⬜ Buy groceries — Due: May 30
[call-dentist] ⭐ Call dentist
```

### `add_task`
Creates a new task.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `text` | string | Yes | Task name |
| `parent_id` | string | No | ID of the parent task; omit for root level |
| `due_date` | string | No | Due date in `YYYY-MM-DD` format |

### `delete_task`
Permanently removes a task and all its children.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string | Yes | Task ID |

### `complete_task`
Marks a task done or undone. Completion propagates to all child tasks, same as clicking the checkbox in the UI.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string | Yes | Task ID |
| `completed` | boolean | No | `true` (default) to complete, `false` to uncomplete |

### `set_due_date`
Sets or clears the due date on a task.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string | Yes | Task ID |
| `due_date` | string | Yes | Date in `YYYY-MM-DD`, or `""` to clear |

### `move_task`
Moves a task to a new position in the tree.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string | Yes | Task to move |
| `target_id` | string | Yes | Reference task |
| `position` | `before` \| `after` \| `inside` | Yes | `before`/`after` makes it a sibling; `inside` makes it a child |
