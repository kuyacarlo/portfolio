import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import hackathons from '../../src/data/hackathons.json' with { type: 'json' };
import { navRoutes, routes } from './routes';

const isPhone = (name: string) => name === 'phone';

for (const route of routes) {
  test.describe(`route ${route}`, () => {
    test('renders one h1, a main target and a skip link first', async ({ page }) => {
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('main#main')).toHaveCount(1);
      await page.keyboard.press('Tab');
      await expect(page.locator(':focus')).toHaveClass(/skip-link/);
    });

    test('has no horizontal page scroll', async ({ page }) => {
      await page.goto(route);
      await page.waitForLoadState('load');
      const { scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(scrollWidth).toBe(innerWidth);
    });

    test('has no serious or critical axe violations', async ({ page }) => {
      await page.goto(route);
      const results = await new AxeBuilder({ page }).exclude('iframe').analyze();
      const blocking = results.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
      expect(blocking).toEqual([]);
    });
  });
}

test('every nav link resolves and marks the current page', async ({ page }, info) => {
  for (const route of navRoutes) {
    await page.goto('/');
    if (isPhone(info.project.name)) await page.getByRole('button', { name: 'Menu' }).click();
    const scope = isPhone(info.project.name) ? page.locator('#mobile-menu') : page.locator('.site-header');
    await scope.locator(`a[href="${route}"]`).click();
    await expect(page).toHaveURL(new RegExp(`${route}$`));
    const current = page.locator(`a[href="${route}"][aria-current="page"]`);
    await expect(current.first()).toBeAttached();
  }
});

test('unknown paths render the 404 page', async ({ page }) => {
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('never committed');
});

test.describe('phone only', () => {
  test.beforeEach(({}, info) => test.skip(!isPhone(info.project.name), 'phone layout'));

  test('menu opens, closes and closes on Esc with focus back on the button', async ({ page }) => {
    await page.goto('/');
    const button = page.locator('.menu-toggle');
    const menu = page.locator('#mobile-menu');
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(button).toHaveText(/close/i);
    await expect(menu).toBeVisible();
    await button.click();
    await expect(menu).toBeHidden();
    await button.click();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();
    await expect(button).toHaveText(/menu/i);
  });

  test('show all expands and collapses projects and competitions', async ({ page }) => {
    await page.goto('/');
    const cards = page.locator('.phone-project-card:visible');
    const initial = await cards.count();
    expect(initial).toBeGreaterThan(0);
    const projects = page.locator('[data-expand-projects]');
    await projects.click();
    await expect(projects).toHaveAttribute('aria-expanded', 'true');
    await expect(projects).toHaveText('SHOW FEWER');
    expect(await cards.count()).toBeGreaterThan(initial);
    await projects.click();
    await expect(cards).toHaveCount(initial);

    const results = page.locator('.phone-result-card:visible');
    const highlightedCount = hackathons.filter((h) => h.podium || h.award).length;
    await expect(results).toHaveCount(highlightedCount);
    await page.locator('[data-expand-competitions]').click();
    expect(await results.count()).toBeGreaterThan(highlightedCount);
  });
});

test('homepage desktop selected work leads with the five featured projects in ink', async ({ page }, info) => {
  test.skip(isPhone(info.project.name), 'desktop layout');
  await page.goto('/');
  const names = page.locator('.work-table .work-row:not(.work-head) .c-name');
  await expect(names).toHaveText([
    'BetterBulakan',
    'Ruta: LTFRB Route Explorer',
    'Kurso: CHED CMO Browser',
    'v4l2loopback-fedora',
    'BulSU Tools',
  ]);
  const bodyColor = await page.evaluate(() => getComputedStyle(document.body).color);
  const colors = await page
    .locator('.work-table .project-primary-link')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).color));
  expect(colors.length).toBe(5);
  for (const color of colors) {
    expect(color).toBe(bodyColor);
    expect(color).not.toBe('rgb(0, 0, 238)');
  }
});

test('/projects drops hackathon submissions and lists the new projects with links', async ({ page }) => {
  await page.goto('/projects');
  const main = page.locator('main');
  for (const name of ['ComplyAIgent', 'WorkSight', 'Kasigla']) {
    await expect(main).not.toContainText(name);
  }
  for (const name of ['Ruta: LTFRB Route Explorer', 'Kurso: CHED CMO Browser', 'BulSU Tools']) {
    await expect(main).toContainText(name);
  }
  for (const href of [
    'https://ruta.kuyacarlo.dev',
    'https://kurso.kuyacarlo.dev',
    'https://bulsu.tools',
    'https://github.com/bulsutools/website',
    'https://github.com/kuyacarlo/quadlet-compose',
    'https://github.com/kuyacarlo/compose-systemd-generator',
    'https://github.com/kuyacarlo/git-profile',
    'https://github.com/kuyacarlo/ssh-profiles',
  ]) {
    await expect(main.locator(`a[href="${href}"]`)).toHaveCount(1);
  }
  const bodyColor = await page.evaluate(() => getComputedStyle(document.body).color);
  const titleColors = await main
    .locator('.project-title-link')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).color));
  expect(titleColors.length).toBeGreaterThan(0);
  for (const color of titleColors) {
    expect(color).toBe(bodyColor);
    expect(color).not.toBe('rgb(0, 0, 238)');
  }
  const sideColors = await main
    .locator('.project-links a')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).color));
  expect(sideColors.length).toBeGreaterThan(0);
  for (const color of sideColors) {
    expect(color).not.toBe(bodyColor);
  }
});

test('/hackathons leads with podiums and awards on black and carries the new links', async ({ page }) => {
  await page.goto('/hackathons');
  const rows = page.locator('.results .result');
  await expect(rows.nth(0)).toContainText('WorkSight');
  await expect(rows.nth(1)).toContainText('BetterTranspo');
  await expect(rows.nth(2)).toContainText('Meowtch');
  const tokens = await page.evaluate(() => {
    const solid = document.createElement('span');
    const solidText = document.createElement('span');
    solid.style.color = 'var(--solid)';
    solidText.style.color = 'var(--solid-text)';
    document.body.append(solid, solidText);
    const out = {
      solid: getComputedStyle(solid).color,
      solidText: getComputedStyle(solidText).color,
    };
    solid.remove();
    solidText.remove();
    return out;
  });
  for (const index of [0, 1, 2]) {
    const row = rows.nth(index);
    await expect(row).toHaveClass(/highlighted/);
    const style = await row.evaluate((el) => {
      const computed = getComputedStyle(el);
      return { background: computed.backgroundColor, color: computed.color };
    });
    expect(style.background).toBe(tokens.solid);
    expect(style.color).toBe(tokens.solidText);
  }
  const caseClosed = page.locator('.result', { hasText: 'Case Closed' });
  await expect(caseClosed.locator('a.r-project')).toHaveAttribute('href', 'https://caseclosed.kuyacarlo.dev/');
  await expect(caseClosed.locator('a.r-source')).toHaveAttribute('href', 'https://github.com/kuyacarlo/case-closed');
  await expect(page.locator('.result', { hasText: 'Kasigla' })).toContainText('AWS Build Over Nights, Health & Well-being track');
  const bodyColor = await page.evaluate(() => getComputedStyle(document.body).color);
  const nonHighlightedColors = await page
    .locator('.result:not(.highlighted) a.r-project')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).color));
  expect(nonHighlightedColors.length).toBeGreaterThan(0);
  for (const color of nonHighlightedColors) {
    expect(color).toBe(bodyColor);
    expect(color).not.toBe('rgb(0, 0, 238)');
  }
  const sourceColor = await caseClosed.locator('a.r-source').evaluate((el) => getComputedStyle(el).color);
  expect(sourceColor).not.toBe(bodyColor);
});

test('notes filter mirrors the layer in the URL and shows the empty state', async ({ page }) => {
  await page.goto('/notes');
  const items = page.locator('.note-list-item:visible');
  const total = await items.count();
  expect(total).toBeGreaterThan(0);
  await page.getByRole('button', { name: '04', exact: true }).click();
  await expect(page).toHaveURL(/\?layer=4$/);
  await expect(page.getByRole('button', { name: '04', exact: true })).toHaveAttribute('aria-pressed', 'true');
  for (const layers of await items.evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.noteLayers ?? ''))) {
    expect(layers.split(',')).toContain('4');
  }
  await page.goto('/notes?layer=1');
  const empty = page.getByText('Nothing at this layer yet.');
  if ((await items.count()) === 0) await expect(empty).toBeVisible();
  else await expect(empty).toBeHidden();
});
