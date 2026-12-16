'use client'

import { Book, Building, ClipboardCheck, GraduationCap } from 'lucide-react'
import { TiltCard } from './pointer-effects'
import { Reveal, Section, useLandingCopy } from './shared'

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
                <TiltCard className="landing-glass lift-card group h-full rounded-2xl border p-4">
                  <span className="mb-2 grid size-[38px] place-items-center rounded-xl bg-primary-soft text-primary-text transition-[translate,rotate] duration-200 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:-rotate-6">
                    <Icon className="size-5" strokeWidth={1.5} aria-hidden />
                  </span>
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
