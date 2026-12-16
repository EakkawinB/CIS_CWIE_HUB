'use client'

import { useEffect, useRef, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

// docs/ui-guide.html: the cursor light and the card tilt run for a mouse only, never under reduced motion.
const FINE = '(hover: hover) and (pointer: fine)'
const REDUCE = '(prefers-reduced-motion: reduce)'

function subscribe(onChange: () => void) {
  const queries = [window.matchMedia(FINE), window.matchMedia(REDUCE)]
  queries.forEach((query) => query.addEventListener('change', onChange))
  return () => queries.forEach((query) => query.removeEventListener('change', onChange))
}

function usePointerEffects() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(FINE).matches && !window.matchMedia(REDUCE).matches,
    () => false
  )
}

/** A soft light that follows the mouse across the landing page. It sits behind the content. */
export function CursorLight() {
  const spot = useRef<HTMLSpanElement>(null)
  const enabled = usePointerEffects()

  useEffect(() => {
    const element = spot.current
    if (!enabled || !element) return
    let frame = 0
    const move = (event: globalThis.PointerEvent) => {
      const { clientX, clientY } = event
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        element.style.transform = `translate3d(${Math.round(clientX)}px, ${Math.round(clientY)}px, 0)`
        element.dataset.hot = 'true'
      })
    }
    const leave = () => {
      cancelAnimationFrame(frame)
      delete element.dataset.hot
    }
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
      leave()
    }
  }, [enabled])

  return <span ref={spot} className="landing-spot" />
}

/** A glass card that leans toward the mouse and catches a glare. `amp` is the most it leans, in degrees. */
export function TiltCard({ amp = 9, className, children, ...rest }: { amp?: number; className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  const card = useRef<HTMLDivElement>(null)
  const frame = useRef(0)
  const enabled = usePointerEffects()

  function move(event: PointerEvent<HTMLDivElement>) {
    const element = card.current
    if (!enabled || !element) return
    const { clientX, clientY } = event
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const box = element.getBoundingClientRect()
      const x = (clientX - box.left) / box.width
      const y = (clientY - box.top) / box.height
      const tiltX = 0.5 - y
      const tiltY = x - 0.5
      const angle = Math.min(1, Math.hypot(tiltX, tiltY) * 2) * amp
      element.dataset.tilting = 'true'
      element.style.transform =
        Math.abs(tiltX) + Math.abs(tiltY) < 0.01 ? '' : `perspective(900px) rotate3d(${tiltX.toFixed(3)}, ${tiltY.toFixed(3)}, 0, ${angle.toFixed(2)}deg)`
      element.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`)
      element.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`)
    })
  }

  function leave() {
    const element = card.current
    cancelAnimationFrame(frame.current)
    if (!element) return
    delete element.dataset.tilting
    element.style.transform = ''
  }

  return (
    <div ref={card} className={cn('tilt-card', className)} onPointerMove={move} onPointerLeave={leave} {...rest}>
      {children}
    </div>
  )
}
