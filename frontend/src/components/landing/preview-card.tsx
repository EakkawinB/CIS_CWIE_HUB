'use client'

import { useEffect, useRef, useState } from 'react'
import { TiltCard } from './pointer-effects'
import { useStill } from './use-still'

type Line = { text: string; tone?: 'ht-muted' | 'ht-ok'; command?: boolean; cursor?: boolean }

const muted = (text: string): Line => ({ text, tone: 'ht-muted' })
const ok = (text: string): Line => ({ text, tone: 'ht-ok' })
const command = (text: string, cursor = false): Line => ({ text, command: true, cursor })

// The commands of the guide's #hero-term-js and what each one prints.
const SCRIPT: [string, Line[]][] = [
  ['gcc hello.c -o hello && ./hello', [ok('Hello, World!')]],
  ['npm run dev', [muted(' '), muted('  VITE v5.4.2  ready in 312 ms'), muted(' '), ok('  ➜  Local:   http://localhost:5173/'), muted('  ➜  press h + enter to show help')]],
  ['python3 -c "print(2**10)"', [muted('1024')]],
  ['git status', [muted('On branch main'), ok('nothing to commit, working tree clean')]],
]

// What the window shows before anything is typed, and all it shows under reduced motion.
const STILL: Line[] = [...SCRIPT.slice(0, 2).flatMap(([text, output]) => [command(text), ...output]), command('', true)]

const MAX_LINES = 14

/**
 * The terminal beside the hero title (docs/ui-guide.html .hp-card.ht). Decoration only,
 * so it is hidden from assistive technology. It types while it is on screen.
 */
export function PreviewCard() {
  const screen = useRef<HTMLDivElement>(null)
  const still = useStill()
  const [typed, setTyped] = useState(STILL)

  useEffect(() => {
    const node = screen.current
    if (still || !node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    // Each start gets a number; a wait that belongs to an older one ends its loop.
    let run = 0
    const wait = (mine: number, ms: number) =>
      new Promise<void>((resolve, reject) => window.setTimeout(() => (mine === run ? resolve() : reject()), ms))

    async function type(mine: number) {
      for (;;) {
        const done: Line[] = []
        const show = (last?: Line) => setTyped((last ? [...done, last] : [...done]).slice(-MAX_LINES))
        const enter = async (text: string, before: number, pace: () => number) => {
          show(command('', true))
          await wait(mine, before)
          for (let end = 1; end <= text.length; end += 1) {
            show(command(text.slice(0, end), true))
            await wait(mine, pace())
          }
        }
        for (const [text, output] of SCRIPT) {
          await enter(text, 500, () => 35 + Math.random() * 45)
          await wait(mine, 250)
          done.push(command(text))
          for (const line of output) {
            done.push(line)
            show()
            await wait(mine, 110)
          }
          await wait(mine, 1100)
        }
        await enter('clear', 400, () => 70)
        await wait(mine, 400)
      }
    }

    const watch = new IntersectionObserver(
      ([entry]) => {
        run += 1
        // The only rejection is a wait that was overtaken.
        if (entry.isIntersecting) type(run).catch(() => {})
      },
      { threshold: 0.2 }
    )
    watch.observe(node)
    return () => {
      run += 1
      watch.disconnect()
    }
  }, [still])

  return (
    <div className="preview-float" aria-hidden="true">
      <TiltCard
        amp={7}
        data-preview-card
        className="landing-glass mx-auto w-full overflow-hidden rounded-[20px] border text-left shadow-[0_24px_60px_-24px_rgba(123,28,62,0.35)] backdrop-blur-[18px]"
      >
        <div className="ht-bar">
          <i />
          <i />
          <i />
          <span>zsh — ~/lab</span>
        </div>
        <div ref={screen} data-terminal className="ht-screen">
          {(still ? STILL : typed).map((line, index) => (
            <div key={index} className={line.tone}>
              {line.command && (
                <>
                  <span className="ht-prompt">cs@lab:~$</span>{' '}
                </>
              )}
              {line.text}
              {line.cursor && <span className="ht-cursor" />}
            </div>
          ))}
        </div>
      </TiltCard>
    </div>
  )
}
