import { create } from 'zustand'

export interface HumpLayer {

  left: number

  width: number

  h: number
}

export interface Drift {
  id: number

  x: number

  w: number

  w0: number

  hMax: number
  layers: HumpLayer[]

  born: number
  tauW: number
  tauH: number
  stagger: number
}

interface CardSnowStore {

  drifts: Record<string, Drift[]>
  update: (key: string, change: (prev: Drift[]) => Drift[]) => void
}

export const useCardSnow = create<CardSnowStore>((set) => ({
  drifts: {},
  update: (key, change) =>
    set((state) => ({
      drifts: { ...state.drifts, [key]: change(state.drifts[key] ?? []) }
    }))
}))
