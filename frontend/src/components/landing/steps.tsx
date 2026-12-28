'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { Section, useLandingCopy } from './shared'
import { useStill } from './use-still'

const FULL_MS = 1600
const EASE_PER_FRAME = 0.045

/**
 * docs/ui-guide.html #steps-dots-js: the line follows the scroll both ways, eased and
 * capped so it moves slowly, and each dot fills when the line gets to it. The classes are
 * set on the nodes directly. Under reduced motion the line is only measured: all drawn.
 */
function useStepLine(box: RefObject<HTMLDivElement | null>, still: boolean) {
  useEffect(() => {
    const root = box.current
    const list = root?.querySelector('ol')
    const line = root?.querySelector<HTMLElement>('[data-steps-line]')
    if (!root || !list || !line) return
    const items = [...list.querySelectorAll('li')]
    const dots = [...list.querySelectorAll<HTMLElement>('[data-step-dot]')]
    let across = false
    let length = 0
    let offsets: number[] = []
    let drawn = 0
    let last = 0
    let frame = 0

    const measure = () => {
      const area = root.getBoundingClientRect()
      across = getComputedStyle(list).display === 'grid'
      const centres = dots.map((dot) => {
        const at = dot.getBoundingClientRect()
        return across ? at.left + at.width / 2 - area.left : at.top + at.height / 2 - area.top
      })
      length = Math.max(0, centres[centres.length - 1] - centres[0])
      offsets = centres.map((centre) => centre - centres[0])
      root.style.setProperty('--sd-a', `${centres[0].toFixed(1)}px`)
      root.style.setProperty('--sd-l', `${length.toFixed(1)}px`)
      drawn = still ? length : Math.min(drawn, length)
    }
    const target = () => {
      const height = window.innerHeight
      const top = root.getBoundingClientRect().top
      if (across) return length * Math.max(0, Math.min(1, (height * 0.85 - top) / (height * 0.45)))
      return Math.max(0, Math.min(length, height * 0.62 - (top + (parseFloat(root.style.getPropertyValue('--sd-a')) || 0))))
    }
    const paint = () => {
      line.style.transform = `${across ? 'scaleX' : 'scaleY'}(${(length ? drawn / length : 0).toFixed(4)})`
      let latest = -1
      items.forEach((item, index) => {
        const on = drawn >= Math.max(0.5, offsets[index] - 10)
        if (on) latest = index
        item.classList.toggle('sd-on', on)
      })
      items.forEach((item, index) => item.classList.toggle('sd-cur', index === latest))
    }
    const tick = (now: number) => {
      const passed = Math.max(0, Math.min(64, now - last || 16))
      last = now
      const wanted = target()
      const most = Math.max(0.6, (length * passed) / FULL_MS)
      let move = (wanted - drawn) * (1 - Math.pow(1 - EASE_PER_FRAME, passed / 16.7))
      move = Math.max(-most, Math.min(most, move))
      drawn += move
      if (Math.abs(wanted - drawn) < 0.4) drawn = wanted
      paint()
      frame = drawn !== wanted ? requestAnimationFrame(tick) : 0
    }
    const kick = () => {
      if (still || frame) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }

    if (!still) root.classList.add('sd-js')
    // Also runs on a change of width, which is what turns the list on its side.
    const watch = new ResizeObserver(() => {
      measure()
      if (still) line.style.transform = 'none'
      else paint()
      kick()
    })
    watch.observe(list)
    window.addEventListener('scroll', kick, { passive: true })
    return () => {
      watch.disconnect()
      window.removeEventListener('scroll', kick)
      cancelAnimationFrame(frame)
      root.classList.remove('sd-js')
      line.style.transform = ''
    }
  }, [box, still])
}

export function Steps() {
  const { t } = useLandingCopy()
  const still = useStill()
  const box = useRef<HTMLDivElement>(null)
  useStepLine(box, still)

  return (
    <Section id="steps" title={t.steps.title}>
      {/* Numbered dots down the side on a phone, across the top on a desktop. */}
      <div ref={box} data-steps-timeline className="steps-tl">
        <span aria-hidden data-steps-line className="steps-ln" />
        <ol>
          {t.steps.items.map((step, index) => (
            // Keyed by place: a new row on a language switch would lose its reached state.
            <li key={index} className="leading-[1.6]">
              <span aria-hidden data-step-dot className="sd-n">
                {index + 1}
              </span>
              <h3 className="font-bold">{step.title}</h3>
              <p className="d text-sm leading-[1.6] text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  )
}
