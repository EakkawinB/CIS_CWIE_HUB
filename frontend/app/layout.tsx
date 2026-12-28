import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { IBM_Plex_Sans_Thai } from 'next/font/google'
import { SessionExpiredPopup } from '@/components/auth/session-expired-popup'
import { Toaster } from '@/components/ui/toast'
import { LanguageProvider } from '@/lib/language-context'
import { AuthProvider } from '@/lib/auth-context'
import './globals.css'

const plex = IBM_Plex_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plex',
})

export const metadata: Metadata = {
  title: 'CIS CWIE Hub | Cooperative & Work-Integrated Education',
  description:
    'CIS CWIE Hub connects students, advisors, mentors, and companies through a digital cooperative education workflow. Department of Computer and Information Science, KMUTNB.',
  generator: 'v0.app',
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: '#7B1C3E',
  // lets env(safe-area-inset-*) keep bars clear of notches
  viewportFit: 'cover',
}

const themeBootstrap = `
(function () {
  try {
    var stored = localStorage.getItem('cwie_theme');
    var theme = stored === 'light' || stored === 'dark'
      ? stored
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  } catch (error) {}
})();
`

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="th"
      className={`${plex.variable} bg-background`}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body className="font-sans antialiased">
        <LanguageProvider>
          <AuthProvider>
            {children}
            <Toaster />
            <SessionExpiredPopup />
            {process.env.NODE_ENV === 'production' && <Analytics />}
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  )
}
