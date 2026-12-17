'use client'

import Image from 'next/image'
import { ChevronDown, Mail, MapPin, Phone } from 'lucide-react'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'
import { EntryLinks, Phrases, Reveal, Section, sectionHeading, useLandingCopy } from './shared'

export function Faq() {
  const { t } = useLandingCopy()

  return (
    <Section id="faq" title={t.faq.title} lead={t.faq.lead} split>
      {/* docs/ui-guide.html .lp details: plain rows, no card. Night, 2026-12-16: none open on load, one at a time. */}
      <Accordion data-faq-list className="max-w-3xl">
        {t.faq.items.map((item, index) => (
          <AccordionItem key={item.q} value={String(index)} className="border-b">
            <AccordionTrigger className="min-h-11 items-center gap-2 py-3 text-left text-base font-semibold hover:no-underline **:data-[slot=accordion-trigger-icon]:hidden">
              {item.q}
              <ChevronDown className="size-[18px] shrink-0 transition-transform duration-200 group-aria-expanded/accordion-trigger:rotate-180" strokeWidth={1.5} aria-hidden />
            </AccordionTrigger>
            <AccordionContent className="text-[15px] leading-relaxed text-muted-foreground">
              <div data-faq-answer className="landing-rise-answer">{item.a}</div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </Section>
  )
}

export function Cta() {
  const { t } = useLandingCopy()

  return (
    <section id="cta" className="scroll-mt-20 px-[18px] pb-7 pt-11 lg:px-10 lg:pt-16">
      <Reveal className="mx-auto max-w-[980px]">
        {/* Night, 2026-12-16: the banner stays still (the guide's card tilts and lifts). */}
        <div className="landing-glass still-card rounded-[16px] border px-[18px] py-7 text-center lg:flex lg:items-center lg:justify-between lg:gap-6 lg:bg-[linear-gradient(120deg,color-mix(in_srgb,var(--primary)_14%,var(--glass)),var(--glass))] lg:px-10 lg:py-9 lg:text-left">
          <div>
            <h2 className={sectionHeading}>
              <Phrases text={t.cta.title} />
            </h2>
            <p className="mt-1.5 text-[15px] text-muted-foreground">{t.cta.lead}</p>
          </div>
          <EntryLinks registerIcon={false} className="mt-4 justify-center lg:mt-0 lg:shrink-0 lg:justify-end" />
        </div>
      </Reveal>
    </section>
  )
}

/** Contact block kept from the previous page (CLAUDE.md R13, F4). */
export function Footer() {
  const { language } = useLanguage()
  const t = getTranslation(language).footer

  return (
    <footer className="px-[18px] pb-[calc(env(safe-area-inset-bottom)+1.75rem)] lg:px-10">
      {/* guide .lp-foot: the rule is as wide as the content, not the screen */}
      <div className="mx-auto grid max-w-[980px] gap-6 border-t border-border pt-7 md:grid-cols-2">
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
