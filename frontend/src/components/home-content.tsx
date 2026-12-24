'use client'

import { MotionConfig } from 'motion/react'
import { ThemeProvider } from '@/components/theme-provider'
import { Cta, Faq, Footer } from '@/components/landing/closing'
import { Companies } from '@/components/landing/companies'
import { useLanding } from '@/components/landing/data'
import { Eligibility } from '@/components/landing/eligibility'
import { Hero } from '@/components/landing/hero'
import { Navbar } from '@/components/landing/navbar'
import { Blobs, PressRipples } from '@/components/landing/motion'
import { CursorLight } from '@/components/landing/pointer-effects'
import { Positions } from '@/components/landing/positions'
import { Roles } from '@/components/landing/roles'
import { Steps } from '@/components/landing/steps'
import { What } from '@/components/landing/what'

export function HomeContent() {
  const [landing, retry] = useLanding()

  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
      <div className="relative isolate min-h-dvh overflow-x-clip">
        <div aria-hidden className="landing-page-bg">
          <Blobs />
          <CursorLight />
        </div>
        <PressRipples />
        <Navbar />
        <main>
          <Hero />
          <What />
          <Roles />
          <Steps />
          <Positions landing={landing} retry={retry} />
          <Companies landing={landing} retry={retry} />
          <Eligibility landing={landing} retry={retry} />
          <Faq />
          <Cta />
        </main>
        <Footer />
      </div>
      </MotionConfig>
    </ThemeProvider>
  )
}
