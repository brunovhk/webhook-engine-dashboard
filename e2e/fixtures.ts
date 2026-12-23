import { expect, test as base, type Page } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';

type Receiver = 'ok' | 'flaky' | 'always-fail';

/** As the backend reaches its own sandbox inside Compose. */
export const receiverUrl = (receiver: Receiver): string =>
  `http://api:3000/sandbox/receiver/${receiver}`;

/** An event type no other test, or earlier run, has used. */
export const uniqueType = (): string => `e2e.${randomBytes(6).toString('hex')}`;

/** The number on an Overview card, or -1 while there is none. */
export async function kpi(page: Page, label: string): Promise<number> {
  const card = page.locator('dl > div').filter({ hasText: label });
  if ((await card.count()) === 0) return -1;
  const text = await card.locator('dd span').first().innerText();
  return Number(text.replace(/\D/g, ''));
}

/** Opens `path` and passes the entrance, as a new visitor does. */
export async function enter(page: Page, path = '/'): Promise<void> {
  await page.goto(path);
  await page.getByRole('button', { name: 'Enter live demo' }).click();
  await expect(
    page.getByRole('button', { name: 'Demo session' }),
  ).toBeVisible();
}

/** Follows a link of the main navigation, behind a button on small screens. */
export async function follow(page: Page, name: string): Promise<void> {
  const menu = page.getByRole('button', { name: 'Open navigation' });
  if (await menu.isVisible()) await menu.click();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name, exact: true })
    .click();
}

const created = z.object({ id: z.string() });
const endpointList = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      url: z.string(),
      isProtectedDemo: z.boolean(),
    }),
  ),
});

/**
 * Sets data up through the dashboard's own proxy and session, from inside the
 * page, so that the browser sends its cookie and Origin.
 */
class Api {
  private readonly endpoints: string[] = [];
  constructor(private readonly page: Page) {}

  private async call(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<unknown> {
    // Sent from the dashboard's page, once it has a session.
    if (this.page.url() === 'about:blank') await enter(this.page);
    const answer = await this.page.evaluate(
      async (request) => {
        const response = await fetch(`/api${request.path}`, {
          method: request.method,
          headers: request.json ? { 'Content-Type': 'application/json' } : {},
          body: request.json,
        });
        const text = await response.text();
        return { status: response.status, text };
      },
      { method, path, json: body ? JSON.stringify(body) : null },
    );
    expect(answer.status, `${method} ${path}: ${answer.text}`).toBeLessThan(
      300,
    );
    if (!answer.text) return null;
    const parsed: unknown = JSON.parse(answer.text);
    return parsed;
  }

  async createEndpoint(receiver: Receiver, eventType: string): Promise<string> {
    const { id } = created.parse(
      await this.call('POST', '/endpoints', {
        url: receiverUrl(receiver),
        eventTypes: [eventType],
      }),
    );
    this.endpoints.push(id);
    return id;
  }

  async pointTo(endpointId: string, receiver: Receiver): Promise<void> {
    await this.call('PATCH', `/endpoints/${endpointId}`, {
      url: receiverUrl(receiver),
    });
  }

  async sendEvent(eventType: string): Promise<string> {
    const { id } = created.parse(
      await this.call('POST', '/events', { eventType, payload: { e2e: true } }),
    );
    return id;
  }

  /** A seeded endpoint: newer ones are deleted after each test. */
  async protectedEndpoint(receiver: Receiver) {
    const { data } = endpointList.parse(
      await this.call('GET', '/endpoints?limit=100'),
    );
    const found = data.find(
      (item) => item.isProtectedDemo && item.url === receiverUrl(receiver),
    );
    if (!found) throw new Error(`No seeded "${receiver}" endpoint`);
    return found;
  }

  async cleanUp(): Promise<void> {
    for (const id of this.endpoints) {
      await this.call('DELETE', `/endpoints/${id}`);
    }
  }
}

export const test = base.extend<{ api: Api }>({
  // Every test fails on a page error, a console error or a blocked resource.
  page: async ({ page }, use) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      // Refused requests are expected, and logged by the browser itself.
      if (
        message.type() === 'error' &&
        !message.text().startsWith('Failed to load resource')
      ) {
        problems.push(message.text());
      }
    });
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        console.error(
          `CSP violation: ${event.violatedDirective} ${event.blockedURI}`,
        );
      });
    });
    await use(page);
    expect(problems, 'page errors and CSP violations').toEqual([]);
  },
  api: async ({ page }, use) => {
    const api = new Api(page);
    await use(api);
    await api.cleanUp();
  },
});

export { expect };
