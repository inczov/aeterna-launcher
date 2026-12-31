import { create } from 'zustand'
import { accountsApi, type AccountsSnapshot } from '@/lib/api'
import type { Account } from '@/types'

interface AccountsStore extends AccountsSnapshot {
  loading: boolean
  error: string | null

  refresh: (silent?: boolean) => Promise<void>
  remove: (id: string) => Promise<void>
  select: (id: string) => Promise<void>
  toggleFavourite: (id: string) => Promise<void>
  relogin: (id: string) => Promise<{ ok: boolean; message?: string }>
}

export const useAccounts = create<AccountsStore>()((set, get) => ({
  accounts: [],
  activeId: null,
  loading: true,
  error: null,

  refresh: async (silent = false) => {
    if (!silent) set({ loading: true, error: null })
    try {
      const snapshot = await accountsApi.list()
      set({ ...snapshot, loading: false })
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : String(err) })
    }
  },

  remove: async (id) => {
    const snapshot = await accountsApi.remove(id)
    set({ ...snapshot })
  },

  select: async (id) => {
    const snapshot = await accountsApi.setActive(id)
    set({ ...snapshot })
  },

  toggleFavourite: async (id) => {
    await accountsApi.toggleFavourite(id)
    await get().refresh()
  },

  relogin: async (id) => {
    const result = await accountsApi.refresh(id)
    await get().refresh()
    return result
  }
}))

export const useActiveAccount = (): Account | null => {
  const accounts = useAccounts((s) => s.accounts)
  const activeId = useAccounts((s) => s.activeId)
  return accounts.find((a) => a.id === activeId) ?? accounts[0] ?? null
}

accountsApi.onAccountsChanged(() => {
  void useAccounts.getState().refresh(true)
})