'use client'

import Image from 'next/image'
import { Mail, MapPin, Phone } from 'lucide-react'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'
import { EntryLinks, Phrases, Reveal, Section, useLandingCopy } from './shared'

export function Faq() {
  const { t } = useLandingCopy()

  return (
    <Section id="faq" title={t.faq.title} lead={t.faq.lead} split>
      <Accordion data-faq-list className="glass max-w-3xl rounded-lg border px-4" defaultValue={['0']} multiple>
        {t.faq.items.map((item, index) => (
          <AccordionItem key={item.q} value={String(index)}>
            <AccordionTrigger className="min-h-11 text-left font-semibold">{item.q}</AccordionTrigger>
            <AccordionContent className="leading-relaxed text-muted-foreground">{item.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </Section>
  )
}

export function Cta() {
  const { t } = useLandingCopy()

  return (
    <section id="cta" className="scroll-mt-20 px-4 py-16 sm:px-6">
      <Reveal className="glass mx-auto max-w-4xl rounded-2xl border px-5 py-10 text-center lg:flex lg:max-w-6xl lg:items-center lg:justify-between lg:gap-6 lg:bg-linear-to-br lg:from-primary/15 lg:to-transparent lg:px-10 lg:py-9 lg:text-left">
        <div>
          <h2 className="text-balance text-2xl font-bold sm:text-3xl">
            <Phrases text={t.cta.title} />
          </h2>
          <p className="mt-2 text-muted-foreground">{t.cta.lead}</p>
        </div>
        <EntryLinks className="mt-6 sm:justify-center lg:mt-0 lg:shrink-0 lg:justify-end" />
      </Reveal>
    </section>
  )
}

/** Contact block kept from the previous page (CLAUDE.md R13, F4). */
export function Footer() {
  const { language } = useLanguage()
  const t = getTranslation(language).footer

  return (
    <footer className="border-t border-border px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-10 sm:px-6">
      <div className="mx-auto grid max-w-6xl gap-8 md:grid-cols-2">
        <div className="flex items-start gap-3">
          <Image src="/cis-kmutnb-logo.png" alt="" width={76} height={54} className="h-12 w-auto object-contain" />
          <p className="text-sm">
            <strong className="block">CIS CWIE Hub</strong>
            <span className="block text-muted-foreground">{t.about}</span>
            <span className="block text-muted-foreground">{t.university}</span>
          </p>
        </div>
        <address className="space-y-2 text-sm not-italic text-muted-foreground [overflow-wrap:anywhere]">
          <p className="flex gap-2">
            <MapPin className="mt-1 size-4 shrink-0" aria-hidden />
            {t.address}
          </p>
          <p className="flex gap-2">
            <Mail className="mt-1 size-4 shrink-0" aria-hidden />
            {t.email}
          </p>
          <p className="flex gap-2">
            <Phone className="mt-1 size-4 shrink-0" aria-hidden />
            {t.phone}
          </p>
        </address>
      </div>
      <p className="mt-8 text-center text-xs text-muted-foreground">{t.copyright}</p>
    </footer>
  )
}
