import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import { useUi } from '@/store/ui'
import { sfx } from '@/lib/sound'
import type { Toast } from '@/types'

const TONE = {
  info: { icon: Info, color: 'var(--accent)' },
  success: { icon: CheckCircle2, color: 'var(--success)' },
  error: { icon: XCircle, color: 'var(--danger)' },
  warn: { icon: AlertTriangle, color: 'var(--warn)' }
} as const

export function Toasts(): JSX.Element {
  const toasts = useUi((s) => s.toasts)
  const dismiss = useUi((s) => s.dismissToast)

  return (
    <div className="pointer-events-none fixed bottom-[62px] right-5 z-[200] flex w-[340px] flex-col items-end gap-2.5">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <ToastCard key={t.id} toast={t} onClose={() => dismiss(t.id)} />
        ))}
      </AnimatePresence>
    </div>
  )
}

function ToastCard({ toast, onClose }: { toast: Toast; onClose: () => void }): JSX.Element {
  const tone = TONE[toast.tone]
  const Icon = tone.icon

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.16 } }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={() => sfx.hover()}
      onClick={() => {
        sfx.close()
        onClose()
      }}
      className="glass pointer-events-auto relative w-full cursor-pointer overflow-hidden rounded-[16px] p-3.5 pl-4 shadow-[0_18px_44px_-16px_rgba(0,0,0,0.8)]"
    >
      <div className="absolute inset-y-0 left-0 w-[3px]" style={{ background: tone.color }} />
      <div className="flex items-start gap-3">
        <Icon className="mt-px size-4 shrink-0" style={{ color: tone.color }} />
        <div className="grow">
          <div className="text-[13px] font-medium leading-snug text-[var(--text)]">
            {toast.title}
          </div>
          {toast.description && (
            <div className="mt-0.5 text-[12px] leading-relaxed text-[var(--text-dim)]">
              {toast.description}
            </div>
          )}
        </div>
      </div>

      <motion.span
        className="absolute inset-x-0 bottom-0 h-px origin-left opacity-60"
        style={{ background: tone.color }}
        initial={{ scaleX: 1 }}
        animate={{ scaleX: 0 }}
        transition={{ duration: 4.2, ease: 'linear' }}
      />
    </motion.div>
  )
}