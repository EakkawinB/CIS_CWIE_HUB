'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Mail, MapPin, Phone } from 'lucide-react'
import { SectionHeading } from './motion-primitives'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'
import { getStatisticsOverview, type StatisticsOverviewDto } from '../services/api'

// ==================== Features ====================
export function Features() {
  const { language } = useLanguage()
  const t = getTranslation(language)

  const features = [
    [t.features.matching, t.features.matchingDesc],
    [t.features.paperless, t.features.paperlessDesc],
    [t.features.monitoring, t.features.monitoringDesc],
    [t.features.evaluation, t.features.evaluationDesc],
    [t.features.multiLanguage, t.features.multiLanguageDesc],
  ]

  return (
    <section id="why" className="bg-surface py-20">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[.7fr_1.3fr] lg:px-8">
        <SectionHeading title={t.features.title} description={t.features.description} />
        <dl className="divide-y divide-border border-y border-border">
          {features.map(([title, description]) => (
            <div key={title} className="grid gap-1 py-5 md:grid-cols-[16rem_1fr] md:gap-8">
              <dt className="font-display font-bold">{title}</dt>
              <dd className="text-sm leading-relaxed text-muted-foreground">{description}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

// ==================== Workflow ====================
export function Workflow() {
  const { language } = useLanguage()
  const t = getTranslation(language)

  return (
    <section id="workflow" className="py-20">
      <div className="mx-auto max-w-5xl px-5 lg:px-8">
        <SectionHeading title={t.workflow.title} description={t.workflow.description} />
        <ol className="mt-8 gap-x-12 sm:columns-2 lg:columns-3">
          {t.workflow.steps.map((step, index) => (
            <li key={step} className="flex break-inside-avoid gap-4 border-t border-border py-4">
              <span className="w-6 shrink-0 font-display font-bold tabular-nums text-primary">
                {index + 1}
              </span>
              <span className="font-medium">{step}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

// ==================== Statistics ====================
export function Statistics() {
  const { language } = useLanguage()
  const t = getTranslation(language)
  const [overview, setOverview] = useState<StatisticsOverviewDto | null>(null)

  useEffect(() => {
    let active = true
    getStatisticsOverview()
      .then((data) => {
        if (active) setOverview(data)
      })
      // No figures are better than invented ones: the band stays hidden.
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  if (!overview) return null

  const stats: [number, string][] = [
    [overview.total_students, t.statistics.students],
    [overview.total_advisors, t.statistics.advisors],
    [overview.total_companies, t.statistics.companies],
  ]
  if (stats.every(([value]) => !value)) return null

  return (
    <section className="bg-primary py-14 text-primary-foreground">
      <dl className="mx-auto grid max-w-5xl gap-8 px-5 sm:grid-cols-3 lg:px-8">
        {stats.map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="mt-1 text-sm text-primary-foreground/80">{label}</dt>
            <dd className="font-display text-4xl font-bold tabular-nums">
              {value.toLocaleString(language === 'th' ? 'th-TH' : 'en-GB')}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

// ==================== FAQ ====================
export function FAQ() {
  const { language } = useLanguage()
  const t = getTranslation(language)

  const faqs = [
    [t.faq.q1, t.faq.a1],
    [t.faq.q3, t.faq.a3],
    [t.faq.q4, t.faq.a4],
    [t.faq.q5, t.faq.a5],
  ]

  return (
    <section id="faq" className="bg-surface py-20">
      <div className="mx-auto max-w-3xl px-5">
        <SectionHeading title={t.faq.title} />

        <Accordion className="mt-10" defaultValue={['item-0']} multiple>
          {faqs.map(([q, a], i) => (
            <AccordionItem key={q} value={`item-${i}`}>
              <AccordionTrigger className="text-left font-semibold">
                {q}
              </AccordionTrigger>
              <AccordionContent className="min-h-[3.5rem] leading-relaxed text-muted-foreground">
                {a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  )
}

// ==================== CTA ====================
export function CTA() {
  const { language } = useLanguage()
  const t = getTranslation(language)

  return (
    <section className="px-5 py-20">
      <div className="mx-auto max-w-6xl rounded-2xl bg-primary px-6 py-12 text-primary-foreground md:px-12">
        <h2 className="max-w-3xl text-balance font-display text-3xl font-bold md:text-4xl">
          {t.cta.title}
        </h2>
        <p className="mt-3 text-primary-foreground/80">{t.cta.subtitle}</p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-lg bg-background px-6 py-3 text-sm font-semibold text-primary transition-colors hover:opacity-90"
          >
            {t.cta.loginNow}
          </Link>
          <Link
            href="/login?mode=register"
            className="inline-flex items-center gap-2 rounded-lg border border-primary-foreground/40 px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-foreground/10"
          >
            {t.nav.register}
          </Link>
        </div>
      </div>
    </section>
  )
}

// ==================== Footer ====================
export function Footer() {
  const { language } = useLanguage()
  const t = getTranslation(language)

  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
        {/* Logo and About */}
        <div className="min-h-[12.5rem]">
          <div className="flex items-center gap-3">
            <Image
              src="/cis-kmutnb-logo.png"
              alt="Official CIS KMUTNB logo"
              width={88}
              height={63}
              className="h-14 w-auto object-contain"
            />
            <div>
              <strong className="font-display">CIS CWIE Hub</strong>
              <p className="text-xs text-muted-foreground">KMUTNB</p>
            </div>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {t.footer.about}
            <br />
            {t.footer.university}
          </p>
        </div>

        {/* Quick Links */}
        <div className="min-h-[12.5rem]">
          <h3 className="text-sm font-bold">{t.footer.quickLinks}</h3>
          <div className="mt-4 flex flex-col gap-3 text-sm text-muted-foreground">
            <Link href="/login">{t.nav.login}</Link>
            <Link href="/login?mode=register">{t.nav.register}</Link>
            <a href="#eligibility">{t.nav.eligibility}</a>
            <a href="#faq">{t.footer.help}</a>
          </div>
        </div>

        {/* Contact */}
        <div className="min-h-[12.5rem]">
          <h3 className="text-sm font-bold">{t.footer.footerContact}</h3>
          <div className="mt-4 flex flex-col gap-3 text-sm text-muted-foreground">
            <span className="flex gap-2">
              <MapPin className="size-4 shrink-0" />
              {t.footer.address}
            </span>
            <span className="flex gap-2">
              <Mail className="size-4" />
              {t.footer.email}
            </span>
            <span className="flex gap-2">
              <Phone className="size-4" />
              {t.footer.phone}
            </span>
          </div>
        </div>
      </div>

      {/* Copyright */}
      <div className="border-t border-border py-5 text-center text-xs text-muted-foreground">
        {t.footer.copyright}
      </div>
    </footer>
  )
}
