'use client'

// The motion layer of docs/ui-guide.html that is not part of one section. All of it
// stops under reduced motion. The guide's magnetic buttons are left out (Night, 2026-12-17).
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useScroll, useTransform } from 'motion/react'
import { useStill } from './use-still'

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** A press on a `.press-ripple` button sends a ring out from the pointer (guide .mv-rip). */
export function PressRipples() {
  useEffect(() => {
    // One listener for the page, so the buttons in the phone menu (a portal) are covered too.
    const press = (event: PointerEvent) => {
      const button = (event.target as Element).closest?.<HTMLElement>('.press-ripple')
      if (!button || still()) return
      const box = button.getBoundingClientRect()
      const size = Math.max(box.width, box.height) * 2.2
      const clip = document.createElement('span')
      const dot = document.createElement('span')
      clip.className = 'press-ripple-clip'
      clip.setAttribute('aria-hidden', 'true')
      dot.className = 'press-ripple-dot'
      dot.style.width = dot.style.height = `${size}px`
      dot.style.left = `${event.clientX - box.left - size / 2}px`
      dot.style.top = `${event.clientY - box.top - size / 2}px`
      clip.appendChild(dot)
      button.appendChild(clip)
      const remove = () => clip.remove()
      dot.addEventListener('animationend', remove)
      window.setTimeout(remove, 900)
    }
    document.addEventListener('pointerdown', press)
    return () => document.removeEventListener('pointerdown', press)
  }, [])
  return null
}

/** Where the nav underline goes: under the link of the section being read, or nowhere (guide .mv-ink). */
export function useSectionInk(relabelled: unknown) {
  const list = useRef<HTMLDivElement>(null)
  const [ink, setInk] = useState<{ x: number; width: number } | null>(null)

  useEffect(() => {
    let frame = 0
    const read = () => {
      frame = 0
      let current: HTMLAnchorElement | null = null
      if (window.scrollY >= 120) {
        list.current?.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((link) => {
          const section = document.getElementById(link.hash.slice(1))
          if (section && section.getBoundingClientRect().top < window.innerHeight * 0.35) current = link
        })
      }
      const link = current as HTMLAnchorElement | null
      const next = link && link.offsetWidth ? { x: link.offsetLeft + 10, width: link.offsetWidth - 20 } : null
      setInk((was) => (was?.x === next?.x && was?.width === next?.width ? was : next))
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(read)
    }
    schedule()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
    // `relabelled` changes with the language, which changes the width of the links.
  }, [relabelled])

  return { list, ink }
}

let circle = 0

/** Opens the new theme as a circle from the button, where the browser can (guide .vt-th). */
export function switchThemeFrom(button: HTMLElement, toggle: () => void) {
  if (still() || !('startViewTransition' in document)) return toggle()
  const root = document.documentElement
  const box = button.getBoundingClientRect()
  root.style.setProperty('--vx', `${box.left + box.width / 2}px`)
  root.style.setProperty('--vy', `${box.top + box.height / 2}px`)
  root.classList.add('theme-circle')
  // A second switch skips the first circle; only the latest one may take the class away.
  const mine = ++circle
  const done = () => {
    if (mine === circle) root.classList.remove('theme-circle')
  }
  document.startViewTransition(toggle).finished.then(done, done)
}

/**
 * The hero title, one word after another (guide .mv-w). The words are written in the
 * copy, not split at run time, so the server and the browser cannot disagree.
 */
export function RevealTitle({ parts }: { parts: string[][] }) {
  let order = 0
  return parts.map((phrase, index) => (
    <Fragment key={index}>
      {index > 0 && ' '}
      <span className="inline-block">
        {phrase.map((word, at) => (
          <span key={at} className="reveal-word" style={{ '--i': order++ } as React.CSSProperties}>
            {word}
          </span>
        ))}
      </span>
    </Fragment>
  ))
}

/** The three blobs, drifting up a little as the page scrolls. */
export function Blobs() {
  const off = useStill()
  const { scrollY } = useScroll()
  const y = useTransform(scrollY, (value) => -Math.min(160, value * 0.12))
  return (
    <motion.div className="absolute inset-0" style={{ y: off ? 0 : y }}>
      <span className="q1" />
      <span className="q2" />
      <span className="q3" />
    </motion.div>
  )
}

/** The hero card falls a little behind the page while it scrolls away. */
export function Parallax({ className, children }: { className?: string; children: ReactNode }) {
  const off = useStill()
  const { scrollY } = useScroll()
  const y = useTransform(scrollY, (value) => Math.min(100, value * 0.1))
  return (
    <motion.div className={className} style={{ y: off ? 0 : y }}>
      {children}
    </motion.div>
  )
}
