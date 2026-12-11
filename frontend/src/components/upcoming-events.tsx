'use client'

import { Clock, MapPin } from 'lucide-react'
import { SectionHeading } from './motion-primitives'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'

export type PublicEvent = {
  id: string
  day: string
  month: string
  title: string
  time: string
  place: string
}

/**
 * Not mounted on the landing page: there is no public source of events yet.
 * Pass real records as `items` when one exists.
 */
export function UpcomingEvents({ items = [] }: { items?: PublicEvent[] }) {
  const { language } = useLanguage()
  const t = getTranslation(language)

  return (
    <section className="py-20">
      <div className="mx-auto max-w-5xl px-5 lg:px-8">
        <SectionHeading title={t.events.title} />
        {items.length === 0 ? (
          <p className="mt-8 border-y border-border py-5 text-sm text-muted-foreground">
            {t.events.empty}
          </p>
        ) : (
          <ul className="mt-8 divide-y divide-border border-y border-border">
            {items.map((event) => (
              <li key={event.id} className="flex items-start gap-5 py-5 md:gap-8">
                <p className="w-16 shrink-0 text-center md:w-[9rem] md:text-left">
                  <strong className="block font-display text-3xl leading-none tabular-nums text-primary">
                    {event.day}
                  </strong>
                  <span className="text-sm text-muted-foreground">{event.month}</span>
                </p>
                <div>
                  <h3 className="font-display text-lg font-semibold">{event.title}</h3>
                  <p className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
                    <span className="flex items-center gap-2">
                      <Clock className="size-4" /> {event.time}
                    </span>
                    <span className="flex items-center gap-2">
                      <MapPin className="size-4" /> {event.place}
                    </span>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
