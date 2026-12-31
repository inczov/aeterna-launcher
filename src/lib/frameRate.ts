
export const TARGET_FPS = 60
export const FRAME_INTERVAL_MS = 1000 / TARGET_FPS


export function createFrameGate(): (now: number) => boolean {
  let next = Number.NEGATIVE_INFINITY
  return (now: number): boolean => {
    if (next === Number.NEGATIVE_INFINITY) {
      next = now + FRAME_INTERVAL_MS
      return true
    }
    if (now < next) return false

    next += FRAME_INTERVAL_MS


    if (next < now - FRAME_INTERVAL_MS) next = now + FRAME_INTERVAL_MS
    return true
  }
}
