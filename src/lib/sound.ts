

type Tone = {

  from: number

  to?: number

  dur?: number

  type?: OscillatorType

  gain?: number

  delay?: number

  attack?: number
}

let ctx: AudioContext | null = null
let master: GainNode | null = null
let soften: BiquadFilterNode | null = null

let enabled = true
let volume = 0.45

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null

    try {
      ctx = new Ctor()
      master = ctx.createGain()
      master.gain.value = volume

      soften = ctx.createBiquadFilter()
      soften.type = 'lowpass'
      soften.frequency.value = 14000
      soften.Q.value = 0.35

      master.connect(soften)
      soften.connect(ctx.destination)
    } catch {
      ctx = null
      master = null
      soften = null
      return null
    }
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {})
  }
  return ctx
}

function tone({
  from,
  to,
  dur = 0.1,
  type = 'sine',
  gain = 0.35,
  delay = 0,
  attack = 0.012
}: Tone): void {
  try {
    const ac = ensureContext()
    if (!ac || !master) return

    const t0 = ac.currentTime + delay
    const t1 = t0 + dur
    const peak = Math.max(0.0001, gain)

    const osc = ac.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, t0)
    if (to !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(to, 20), t1)
    }

    const env = ac.createGain()
    env.gain.setValueAtTime(0.0001, t0)
    env.gain.linearRampToValueAtTime(peak, t0 + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, t1)

    osc.connect(env)
    env.connect(master)
    osc.start(t0)
    osc.stop(t1 + 0.03)
  } catch {

  }
}

function air(dur = 0.22, gain = 0.05, from = 700, to = 260): void {
  try {
    const ac = ensureContext()
    if (!ac || !master) return

    const t0 = ac.currentTime
    const frames = Math.max(1, Math.floor(ac.sampleRate * dur))
    const buffer = ac.createBuffer(1, frames, ac.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < frames; i++) {
      const x = i / frames
      data[i] = (Math.random() * 2 - 1) * (1 - x) ** 2
    }

    const src = ac.createBufferSource()
    src.buffer = buffer

    const filter = ac.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = 0.9
    filter.frequency.setValueAtTime(from, t0)
    filter.frequency.exponentialRampToValueAtTime(to, t0 + dur)

    const env = ac.createGain()
    env.gain.setValueAtTime(0.0001, t0)
    env.gain.linearRampToValueAtTime(gain, t0 + 0.03)
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)

    src.connect(filter)
    filter.connect(env)
    env.connect(master)
    src.start(t0)
    src.stop(t0 + dur + 0.02)
  } catch {

  }
}

const canPlay = (): boolean => enabled && volume > 0

export const sfx = {
  configure(next: { enabled?: boolean; volume?: number }): void {
    if (next.enabled !== undefined) enabled = next.enabled
    if (next.volume !== undefined) volume = Math.min(1, Math.max(0, next.volume))
    if (master) master.gain.value = volume
  },

  hover(): void {
    if (!canPlay()) return
    tone({ from: 480, to: 580, dur: 0.06, type: 'sine', gain: 0.035, attack: 0.02 })
  },

  click(): void {
    if (!canPlay()) return
    tone({ from: 620, to: 820, dur: 0.09, type: 'sine', gain: 0.045, attack: 0.012 })
  },

  press(): void {
    if (!canPlay()) return
    tone({ from: 440, to: 540, dur: 0.09, type: 'sine', gain: 0.04, attack: 0.01 })
  },

  toggle(on: boolean): void {
    if (!canPlay()) return
    if (on) {
      tone({ from: 560, to: 760, dur: 0.09, type: 'sine', gain: 0.05 })
      tone({ from: 880, to: 1000, dur: 0.08, type: 'sine', gain: 0.035, delay: 0.04 })
    } else {
      tone({ from: 700, to: 560, dur: 0.1, type: 'sine', gain: 0.045 })
    }
  },

  page(): void {
    if (!canPlay()) return
    air(0.26, 0.03, 620, 240)
    tone({ from: 350, to: 430, dur: 0.16, type: 'sine', gain: 0.04, attack: 0.04 })
  },

  open(): void {
    if (!canPlay()) return
    tone({ from: 580, to: 740, dur: 0.12, type: 'sine', gain: 0.05, attack: 0.015 })
  },

  close(): void {
    if (!canPlay()) return
    tone({ from: 720, to: 580, dur: 0.13, type: 'sine', gain: 0.045, attack: 0.012 })
  },

  success(): void {
    if (!canPlay()) return
    tone({ from: 560, dur: 0.1, type: 'sine', gain: 0.045 })
    tone({ from: 660, dur: 0.1, type: 'sine', gain: 0.04, delay: 0.07 })
    tone({ from: 800, dur: 0.2, type: 'sine', gain: 0.04, delay: 0.14, attack: 0.02 })
  },

  error(): void {
    if (!canPlay()) return
    tone({ from: 360, to: 270, dur: 0.26, type: 'sine', gain: 0.045, attack: 0.015 })
    tone({ from: 220, to: 180, dur: 0.3, type: 'sine', gain: 0.03, delay: 0.03 })
  },

  notify(): void {
    if (!canPlay()) return
    tone({ from: 760, dur: 0.09, type: 'sine', gain: 0.035 })
    tone({ from: 940, dur: 0.18, type: 'sine', gain: 0.03, delay: 0.07 })
  },

  launch(): void {
    if (!canPlay()) return
    tone({ from: 280, dur: 0.16, type: 'sine', gain: 0.04 })
    tone({ from: 350, dur: 0.16, type: 'sine', gain: 0.04, delay: 0.08 })
    tone({ from: 420, dur: 0.16, type: 'sine', gain: 0.04, delay: 0.16 })
    tone({ from: 550, to: 630, dur: 0.34, type: 'sine', gain: 0.045, delay: 0.24, attack: 0.03 })
  },

  tick(): void {
    if (!canPlay()) return
    tone({ from: 900, to: 900, dur: 0.03, type: 'sine', gain: 0.015, attack: 0.008 })
  }
}
