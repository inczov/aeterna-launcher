import { markdownToText } from '@/lib/markdown'

export function releaseSummary(notes: string): string {
  const lines = markdownToText(notes).split('\n').map((line) => line.trim()).filter(Boolean)
  const paragraph = lines.find((line) => line.length > 45 && !line.startsWith('• ')) ?? lines[0] ?? ''
  return paragraph.length > 280 ? paragraph.slice(0, 277).trimEnd() + '…' : paragraph
}
