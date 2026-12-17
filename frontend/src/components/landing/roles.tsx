'use client'

import { motion } from 'motion/react'
import { Book, Building, ClipboardCheck, GraduationCap } from 'lucide-react'
import { TiltCard } from './pointer-effects'
import { EASE, Reveal, Section, useLandingCopy } from './shared'

const ICONS = [GraduationCap, Book, Building, ClipboardCheck]

export function Roles() {
  const { t } = useLandingCopy()

  return (
    <Section id="roles" title={t.roles.title} lead={t.roles.lead}>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-3">
        {t.roles.items.map((role, index) => {
          const Icon = ICONS[index]
          return (
            <li key={role.title}>
              <Reveal delay={index * 0.07} className="h-full">
                <TiltCard className="landing-glass lift-card group h-full rounded-[16px] border p-4">
                  {/* guide lpmPop: the icon pops in as its card arrives; hover still tilts it */}
                  <motion.span
                    data-pop-icon
                    initial={{ opacity: 0, scale: 0.6, rotate: -8 }}
                    whileInView={{ opacity: 1, scale: [0.6, 1.06, 1], rotate: 0 }}
                    viewport={{ once: true, amount: 0.6 }}
                    transition={{ duration: 0.32, delay: index * 0.07 + 0.1, ease: EASE }}
                    className="mb-2 grid size-[38px] place-items-center rounded-[12px] bg-primary-soft text-primary-text transition-[translate,rotate] duration-200 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:-rotate-6">
                    <Icon className="size-5" strokeWidth={1.5} aria-hidden />
                  </motion.span>
                  <h3 className="font-bold">{role.title}</h3>
                  <p className="text-sm text-muted-foreground">{role.body}</p>
                </TiltCard>
              </Reveal>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
