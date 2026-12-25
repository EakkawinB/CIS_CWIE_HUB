// docs/ui-guide.html .btn, .field and .tbl, as the staff screens use them.
import { cn } from '@/lib/utils'

const small =
  'inline-flex min-h-8 shrink-0 items-center justify-center gap-1 rounded-[10px] px-2.5 text-[13px] font-semibold transition-[opacity,background-color] duration-150 disabled:pointer-events-none disabled:opacity-45 pointer-coarse:min-h-11'
export const filled = cn(small, 'bg-primary text-primary-foreground hover:opacity-90')
export const outline = cn(small, 'border border-border bg-card text-foreground hover:bg-muted')

export const table =
  'w-full border-collapse text-sm [&_td]:border-b [&_td]:border-border [&_td]:px-2.5 [&_td]:py-2 [&_th]:border-b [&_th]:border-border [&_th]:bg-muted [&_th]:px-2.5 [&_th]:py-2 [&_th]:text-left [&_th]:font-medium [&_th]:text-muted-foreground'

export const field =
  'mt-1 block w-full rounded-[10px] border border-input bg-card px-3 py-2 text-[15px] font-normal text-foreground outline-none [&:not(textarea)]:h-11 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60'
