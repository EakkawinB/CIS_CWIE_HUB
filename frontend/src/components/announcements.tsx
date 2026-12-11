'use client'

import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'

export type PublicAnnouncement = {
  id: string
  date: string
  tag?: string
  title: string
  desc: string
}

/**
 * Not mounted on the landing page: there is no public source of announcements yet.
 * Pass real records as `items` when one exists.
 */
export function Announcements({ items = [] }: { items?: PublicAnnouncement[] }) {
  const { language } = useLanguage()
  const t = getTranslation(language)

  return (
    <section id="announcements" className="border-y border-border bg-surface py-20">
      <div className="mx-auto max-w-5xl px-5 lg:px-8">
        <h2 className="font-display text-3xl font-bold tracking-tight">{t.announcements.title}</h2>
        {items.length === 0 ? (
          <p className="mt-8 border-y border-border py-5 text-sm text-muted-foreground">
            {t.announcements.empty}
          </p>
        ) : (
          <ul className="mt-8 divide-y divide-border border-y border-border">
            {items.map((item) => (
              <li key={item.id} className="grid gap-1 py-5 md:grid-cols-[11rem_1fr] md:gap-8">
                <p className="text-sm text-muted-foreground">
                  {item.date}
                  {item.tag ? (
                    <span className="ml-3 font-semibold text-primary md:ml-0 md:mt-1 md:block">{item.tag}</span>
                  ) : null}
                </p>
                <div>
                  <h3 className="font-display text-lg font-semibold">{item.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
