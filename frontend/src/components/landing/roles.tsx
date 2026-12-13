'use client'

import { Briefcase, ClipboardCheck, GraduationCap, UserRoundSearch } from 'lucide-react'
import { Reveal, Section, useLandingCopy } from './shared'

const ICONS = [GraduationCap, UserRoundSearch, Briefcase, ClipboardCheck]

export function Roles() {
  const { t } = useLandingCopy()

  return (
    <Section id="roles" title={t.roles.title} lead={t.roles.lead}>
      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {t.roles.items.map((role, index) => {
          const Icon = ICONS[index]
          return (
            <li key={role.title}>
              <Reveal delay={index * 0.07} className="glass group h-full rounded-lg border p-5">
                <span className="grid size-11 place-items-center rounded-lg bg-primary-soft text-primary-text transition-transform duration-200 motion-safe:group-hover:-rotate-6">
                  <Icon className="size-5" strokeWidth={1.5} aria-hidden />
                </span>
                <h3 className="mt-4 font-semibold">{role.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{role.body}</p>
              </Reveal>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
