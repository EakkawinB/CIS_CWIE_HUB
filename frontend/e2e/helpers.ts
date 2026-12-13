import { expect, type Locator, type Page, type Route } from '@playwright/test'

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': 'Retry-After',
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

/** Answers every API call, so the tests need no backend. */
export async function stubApi(page: Page, replies: Record<string, unknown> = {}) {
  await page.route(/\/\/(localhost|127\.0\.0\.1):8000\//, (route: Route) => {
    const { pathname } = new URL(route.request().url())
    const found = replies[pathname] ?? {}
    const { json, status = 200, headers = {} } = isReply(found) ? found : { json: found }
    return route.fulfill({ status, json, headers: { ...CORS, ...headers } })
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
