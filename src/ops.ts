import type { DropPosition, TreeNode } from './types.js'

function toSlug(value: string): string {
  const normalized = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || 'task'
}

export function uid(label = 'task'): string {
  return toSlug(label)
}

export const dc = <T>(obj: T): T => JSON.parse(JSON.stringify(obj)) as T

export function makeUniqueUid(
  tree: TreeNode[],
  label = 'task',
  excludeId?: string,
): string {
  const base = uid(label)
  const used = new Set<string>()

  const collect = (nodes: TreeNode[]): void => {
    for (const node of nodes) {
      if (node.id !== excludeId) used.add(node.id)
      collect(node.children)
    }
  }
  collect(tree)

  if (!used.has(base)) return base

  let count = 2
  let candidate = `${base}-${count}`
  while (used.has(candidate)) {
    count += 1
    candidate = `${base}-${count}`
  }
  return candidate
}

export const makeNode = (tree: TreeNode[], label = 'task'): TreeNode => ({
  id: makeUniqueUid(tree, label),
  text: label === 'task' ? '' : label,
  kind: 'task',
  completed: false,
  collapsed: false,
  starred: false,
  children: [],
})

export function findNode(nodes: TreeNode[], id: string): TreeNode | null {
  for (const node of nodes) {
    if (node.id === id) return node
    const found = findNode(node.children ?? [], id)
    if (found) return found
  }
  return null
}

export function getLeaves(node: TreeNode): TreeNode[] {
  if (!node.children.length) {
    return node.kind === 'folder' ? [] : [node]
  }
  return node.children.flatMap(getLeaves)
}

export function upd(
  tree: TreeNode[],
  id: string,
  fn: (node: TreeNode) => void,
): TreeNode[] {
  const clone = dc(tree)
  const walk = (nodes: TreeNode[]): boolean => {
    for (const node of nodes) {
      if (node.id === id) {
        fn(node)
        return true
      }
      if (walk(node.children)) return true
    }
    return false
  }
  walk(clone)
  return clone
}

export function rem(nodes: TreeNode[], id: string): TreeNode[] {
  return nodes
    .filter((node) => node.id !== id)
    .map((node) => ({ ...node, children: rem(node.children, id) }))
}

function propagate(nodes: TreeNode[]): void {
  for (const node of nodes) {
    if (node.children.length) {
      propagate(node.children)
      if (node.kind === 'folder') {
        node.completed = false
        continue
      }
      const leaves = getLeaves(node)
      node.completed = leaves.length > 0 && leaves.every((leaf) => leaf.completed)
      continue
    }
    if (node.kind === 'folder') {
      node.completed = false
    }
  }
}

export function toggleTree(tree: TreeNode[], id: string): TreeNode[] {
  const clone = dc(tree)

  function walk(nodes: TreeNode[]): boolean {
    for (const node of nodes) {
      if (node.id === id) {
        if (node.kind === 'folder') return true
        if (!node.children.length) {
          node.completed = !node.completed
        } else {
          const allDone = getLeaves(node).every((leaf) => leaf.completed)
          const setAll = (target: TreeNode, value: boolean): void => {
            if (!target.children.length) {
              if (target.kind !== 'folder') target.completed = value
            } else {
              target.children.forEach((child) => setAll(child, value))
            }
          }
          setAll(node, !allDone)
        }
        return true
      }
      if (walk(node.children)) return true
    }
    return false
  }

  walk(clone)
  propagate(clone)
  return clone
}

export function addSib(
  tree: TreeNode[],
  afterId: string,
  newNode: TreeNode,
): TreeNode[] {
  const clone = dc(tree)
  const insert = (nodes: TreeNode[]): boolean => {
    const index = nodes.findIndex((node) => node.id === afterId)
    if (index !== -1) {
      nodes.splice(index + 1, 0, newNode)
      return true
    }
    for (const node of nodes) {
      if (insert(node.children)) return true
    }
    return false
  }
  if (!insert(clone)) clone.push(newNode)
  return clone
}

export function moveN(
  tree: TreeNode[],
  dragId: string,
  targetId: string,
  pos: DropPosition,
): TreeNode[] {
  if (dragId === targetId) return tree

  const clone = dc(tree)
  let dragged: TreeNode | null = null

  const extract = (nodes: TreeNode[]): boolean => {
    const index = nodes.findIndex((node) => node.id === dragId)
    if (index !== -1) {
      ;[dragged] = nodes.splice(index, 1)
      return true
    }
    for (const node of nodes) {
      if (extract(node.children)) return true
    }
    return false
  }

  extract(clone)
  if (!dragged) return tree

  const insert = (nodes: TreeNode[]): boolean => {
    const index = nodes.findIndex((node) => node.id === targetId)
    if (index !== -1) {
      if (pos === 'before') {
        nodes.splice(index, 0, dragged as TreeNode)
      } else if (pos === 'after') {
        nodes.splice(index + 1, 0, dragged as TreeNode)
      } else {
        nodes[index].children.push(dragged as TreeNode)
        nodes[index].collapsed = false
      }
      return true
    }
    for (const node of nodes) {
      if (insert(node.children)) return true
    }
    return false
  }

  insert(clone)
  return clone
}

export function formatTreeText(nodes: TreeNode[], depth = 0): string {
  const indent = '  '.repeat(depth)
  const lines: string[] = []

  for (const node of nodes) {
    const isFolder = node.kind === 'folder'
    const leaves = isFolder ? [] : getLeaves(node)
    const done = leaves.filter((l) => l.completed).length
    const total = leaves.length

    const prefix = isFolder
      ? '📁'
      : node.starred
        ? '⭐'
        : node.completed
          ? '✅'
          : '⬜'

    const progress =
      isFolder && node.children.length
        ? ''
        : !isFolder && total > 1
          ? ` (${done}/${total} done)`
          : ''

    const due = node.dueDate ? ` — Due: ${formatDueDateSimple(node.dueDate)}` : ''

    lines.push(`${indent}[${node.id}] ${prefix} ${node.text || '(untitled)'}${progress}${due}`)

    if (node.children.length) {
      lines.push(formatTreeText(node.children, depth + 1))
    }
  }

  return lines.join('\n')
}

function formatDueDateSimple(dueDate: string): string {
  const today = new Date().toISOString().slice(0, 10)
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const tomorrowStr = tomorrow.toISOString().slice(0, 10)

  if (dueDate < today) return 'Overdue'
  if (dueDate === today) return 'Today'
  if (dueDate === tomorrowStr) return 'Tomorrow'

  const [year, month, day] = dueDate.split('-').map(Number)
  const d = new Date(year, month - 1, day)
  const thisYear = new Date().getFullYear()
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() !== thisYear ? { year: 'numeric' } : {}),
  })
}
