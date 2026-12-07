'use client'

import { Reveal } from './motion-primitives'
import { ArrowUpRight, Megaphone } from 'lucide-react'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'

export function Announcements() {
  const { language } = useLanguage()
  const t = getTranslation(language)
  const items = t.announcementsList

  return (
    <section id="announcements" className="border-y border-border bg-surface py-20">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-5 sm:flex-row sm:justify-between lg:px-8">
        <Reveal>
          <span className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
            <Megaphone className="size-3.5" /> {t.announcements.badge}
          </span>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight">
            {t.announcements.title}
          </h2>
        </Reveal>
        <a href="#" className="inline-flex items-center gap-1 rounded-lg text-sm font-semibold text-primary hover:underline">
          {t.announcements.viewAll} <ArrowUpRight className="size-4" />
        </a>
      </div>
      <div className="mt-10 px-5">
        <div className="mx-auto grid max-w-7xl gap-5 md:grid-cols-2 xl:grid-cols-3">
          {items.map((a, i) => (
            <article
              key={`${a.title}-${i}`}
              className="rounded-2xl border border-border bg-background p-6"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  {a.tag}
                </span>
                <span className="text-xs text-muted-foreground">{a.date}</span>
              </div>
              <h3 className="mt-4 min-h-[3.5rem] font-display text-lg font-semibold">{a.title}</h3>
              <p className="mt-2 min-h-[3rem] text-sm leading-relaxed text-muted-foreground">{a.desc}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
