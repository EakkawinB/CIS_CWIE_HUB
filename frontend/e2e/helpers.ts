import { expect, type Locator, type Page, type Route } from '@playwright/test'

// The app sends the session cookie (credentials: 'include'), so the browser refuses a
// wildcard origin or header list: echo what the request asked for, like the real API.
export const corsFor = (route: Route) => {
  const request = route.request()
  return {
    'access-control-allow-origin': request.headers()['origin'] ?? 'http://localhost:3100',
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? 'content-type',
    'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    'access-control-expose-headers': 'Retry-After',
    vary: 'Origin',
  }
}

export interface Reply {
  status?: number
  json: unknown
  headers?: Record<string, string>
}

export const reply = (json: unknown, status = 200, headers: Record<string, string> = {}): Reply => ({
  json,
  status,
  headers,
})

const isReply = (value: unknown): value is Reply =>
  typeof value === 'object' && value !== null && 'json' in value

const sessions = new WeakMap<Page, Reply>()

/**
 * Makes `GET /auth/me` answer as this account for the page, as the cookie session
 * would. Without it nobody is signed in (401). Call before `stubApi` or any `open`.
 */
export function signedInAs(page: Page, role = 'student', roles: string[] = [role], email = `${role}@email.kmutnb.ac.th`) {
  sessions.set(page, reply({ user: { email, role, active_role: role, roles, profile_id: '1', permissions: [] } }))
}

/** Answers every API call, so the tests need no backend. */
export async function stubApi(page: Page, replies: Record<string, unknown> = {}) {
  const answers: Record<string, unknown> = {
    '/auth/me': sessions.get(page) ?? reply({ detail: 'Not authenticated' }, 401),
    ...replies,
  }
  await page.route(/\/\/(localhost|127\.0\.0\.1):8000\//, (route: Route) => {
    const { pathname } = new URL(route.request().url())
    const found = answers[pathname] ?? {}
    const { json, status = 200, headers = {} } = isReply(found) ? found : { json: found }
    return route.fulfill({ status, json, headers: { ...corsFor(route), ...headers } })
  })
}

/**
 * Axe reads colours as they are on screen: text that is still fading in fails the
 * contrast rule. Wait for every fade before scanning.
 */
export async function fadedIn(scope: Page | Locator) {
  await expect
    .poll(() => scope.locator('[style*="opacity"]').evaluateAll((nodes) => nodes.every((node) => getComputedStyle(node).opacity === '1')))
    .toBe(true)
}

export function collectPageErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(String(error)))
  return errors
}
