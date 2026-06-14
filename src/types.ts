export type TreeNode = {
  id: string
  text: string
  kind?: 'task' | 'folder'
  dueDate?: string
  completed: boolean
  collapsed: boolean
  starred: boolean
  children: TreeNode[]
}

export type Breadcrumb = {
  id: string
  text: string
}

export type SuggestionHideRule = {
  untilDateMs?: number
  untilTaskId?: string
}

export type SuggestionHideMap = Record<string, SuggestionHideRule>

export type PersistedState = {
  tree: TreeNode[]
  zoom: Breadcrumb[]
  view: 'tree' | 'harvest'
  suggestionHides: SuggestionHideMap
  localUpdatedAtMs?: number
  lastSyncedFingerprint?: string
  lastSyncedUserId?: string
  serverUpdatedAtMs?: number
}

export type DropPosition = 'before' | 'after' | 'inside'
