'use client'

import { SiteHeader } from '@/components/site-header'
import { Hero } from '@/components/hero'
import { EligibilityChecker } from '@/components/eligibility-checker'
import { ThemeProvider } from '@/components/theme-provider'
import {
  Features,
  Workflow,
  Statistics,
  FAQ,
  CTA,
  Footer,
} from '@/components/landing-sections'

export function HomeContent() {
  return (
    <ThemeProvider>
      <main className="overflow-hidden bg-background">
        <SiteHeader />
        <Hero />
        <EligibilityChecker />
        <Features />
        <Workflow />
        <Statistics />
        <FAQ />
        <CTA />
        <Footer />
      </main>
    </ThemeProvider>
  )
}
