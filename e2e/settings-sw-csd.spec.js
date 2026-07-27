// E2E for the new "Portal SW.com.mx" and "Certificados (CSD)" tabs
// in Settings.
//
// Verifies:
//   - The two new tabs are present
//   - The CSD tab renders the internal upload form (.cer + .key +
//     password) and the submit button enables once all fields are set
import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const SHOT_DIR = path.join(process.cwd(), 'e2e', 'screenshots', 'settings-sw-csd');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const OWNER = {
  _id: 'u-owner', email: 'owner@nefesh.local', username: 'owner',
  fullName: 'Owner Nefesh', role: 'owner',
  emisorConfig: {
    sw_config: { swUserId: 'mock-sw-123', email: 'owner@nefesh.local' },
  },
};

const setupAuth = async (ctx, user) => {
  await ctx.addInitScript((u) => {
    localStorage.setItem('token', 'fake.jwt.token');
    localStorage.setItem('user', JSON.stringify(u));
  }, user);
};

const stubTeamList = async (ctx) => {
  await ctx.route(/\/api\/auth\/team/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) })
  );
};

const stubMe = async (ctx, user) => {
  // The Settings page calls /api/users/me (the userService endpoint)
  // — not /api/auth/me. Stub both so the page renders regardless.
  await ctx.route('**/api/users/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { user } }) })
  );
  await ctx.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { user } }) })
  );
};

test.describe('Settings — SW.com.mx & CSD', () => {
  test('owner sees the new tabs in the Settings nav', async ({ page, context }) => {
    await setupAuth(context, OWNER);
    await stubTeamList(context);
    await stubMe(context, OWNER);
    await context.route(/\/api\/users\/me\/emisor-config/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { sw_config: { swUserId: 'mock-123', email: 'owner@nefesh.local' } } }) })
    );
    await page.goto('http://localhost:3003/settings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /Portal SW\.com\.mx/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Certificados/ })).toBeVisible();
  });

  test('CSD tab shows the internal upload form', async ({ page, context }) => {
    await setupAuth(context, OWNER);
    await stubTeamList(context);
    await stubMe(context, OWNER);
    await context.route(/\/api\/users\/me\/emisor-config/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { sw_config: { swUserId: 'mock-123', email: 'owner@nefesh.local' } } }) })
    );
    // No CSD saved yet
    await context.route('**/api/csd/certificado', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, error: 'No hay ningún CSD guardado', code: 'MISSING_CSD' }) })
    );
    await page.goto('http://localhost:3003/settings', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Certificados/ }).click();

    await expect(page.locator('h2', { hasText: 'Certificados de Sello Digital' })).toBeVisible();
    await expect(page.locator('text=No hay ningún CSD guardado')).toBeVisible();
    await expect(page.locator('#csd_cer')).toBeVisible();
    await expect(page.locator('#csd_key')).toBeVisible();
    await expect(page.locator('#csd_password')).toBeVisible();

    // Submit disabled until files + password are set
    const submit = page.getByRole('button', { name: /Subir CSD/ });
    await expect(submit).toBeDisabled();
    await page.setInputFiles('#csd_cer', { name: 'certificado.cer', mimeType: 'application/x-x509-cert', buffer: Buffer.from([0x30]) });
    await page.setInputFiles('#csd_key', { name: 'llave.key', mimeType: 'application/octet-stream', buffer: Buffer.from([0x30]) });
    await page.fill('#csd_password', '12345678a');
    await expect(submit).toBeEnabled();

    await page.screenshot({ path: path.join(SHOT_DIR, '01-csd-tab.png'), fullPage: true });
  });

  test('SW.com.mx tab shows the existing account info', async ({ page, context }) => {
    await setupAuth(context, OWNER);
    await stubTeamList(context);
    await stubMe(context, OWNER);
    page.on('pageerror', (e) => console.log('PAGE ERROR:', e.message));
    page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text()); });
    await context.route(/\/api\/users\/me\/emisor-config/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { sw_config: { swUserId: 'mock-123', email: 'owner@nefesh.local' } } }) })
    );
    await page.goto('http://localhost:3003/settings', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Portal SW\.com\.mx/ }).click();
    await page.waitForTimeout(800);
    const visible = await page.locator('text=SW User ID').isVisible().catch(() => false);
    if (!visible) {
      console.log('Body text:', (await page.locator('body').innerText()).substring(0, 800));
      const title = await page.title();
      console.log('Title:', title);
    }
    await expect(page.locator('text=SW User ID')).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, '02-sw-tab.png'), fullPage: true });
  });
});
