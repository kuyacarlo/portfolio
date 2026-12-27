import { expect, test } from '@playwright/test';
import certData from '../../src/data/certs.json' with { type: 'json' };
import resume from '../../src/data/resume.json' with { type: 'json' };

const isPhone = (name: string) => name === 'phone';

test('resume: phone shows at most 2 bullets per entry until "more" is pressed', async ({ page }, info) => {
  test.skip(!isPhone(info.project.name), 'phone layout');
  await page.goto('/resume');
  const entries = page.locator('[data-resume-entry]');
  await expect(entries).toHaveCount(resume.experience.length);
  for (let i = 0; i < resume.experience.length; i += 1) {
    const entry = entries.nth(i);
    const total = resume.experience[i].bullets.length;
    await expect(entry.locator('li:visible')).toHaveCount(Math.min(total, 2));
    const more = entry.getByRole('button', { name: 'more' });
    if (total <= 2) {
      await expect(more).toHaveCount(0);
      continue;
    }
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await more.click();
    await expect(entry.getByRole('button', { name: 'less' })).toHaveAttribute('aria-expanded', 'true');
    await expect(entry.locator('li:visible')).toHaveCount(total);
    await entry.getByRole('button', { name: 'less' }).click();
    await expect(entry.locator('li:visible')).toHaveCount(2);
  }
});

test('resume: desktop shows every bullet and no toggle', async ({ page }, info) => {
  test.skip(isPhone(info.project.name), 'desktop layout');
  await page.goto('/resume');
  const bullets = resume.experience.reduce((sum, entry) => sum + entry.bullets.length, 0);
  await expect(page.locator('[data-resume-entry] li:visible')).toHaveCount(bullets);
  await expect(page.locator('[data-resume-more]:visible')).toHaveCount(0);
});

test('resume: print view matches CV structure and omits private contact details', async ({ page }, info) => {
  test.skip(isPhone(info.project.name), 'desktop print view');
  await page.goto('/resume');
  await page.emulateMedia({ media: 'print' });

  const printView = page.locator('.resume-print');
  await expect(printView).toBeVisible();
  await expect(page.locator('.resume-hero')).toBeHidden();

  await expect(printView.locator('h2')).toHaveText([
    'Skills',
    'Experience',
    'Hackathons',
    'Open-Source Projects',
    'Speaking Engagements',
    'Leadership & Involvement',
    'Certifications & Trainings',
    'Education',
  ]);

  const header = printView.locator('.print-header');
  await expect(header).toContainText('John Carlo Santos');
  await expect(header).toContainText('Bulacan, Philippines');
  await expect(header).toContainText('santos.karlo@outlook.com');
  await expect(header).toContainText('linkedin.com/in/kuyacarlo');
  await expect(header).toContainText('github.com/kuyacarlo');
  await expect(header).toContainText('kuyacarlo.dev');
  await expect(header).not.toContainText('09938650372');
  await expect(header).not.toContainText('San Francisco');

  await expect(printView).toContainText('Millia Labs Pte. Ltd.');
  await expect(printView).toContainText('200 production issues');
  await expect(printView).toContainText('NASA Space Apps 2026');
  await expect(printView).toContainText('quadlet-compose + generator');
  await expect(printView).toContainText('QC for Devs and Data Professionals');
  await expect(printView).toContainText('Introduction to IoT');
  await expect(printView).toContainText('Expected 2028');
});

test('certs: only certs with a verify link render, with no placeholder cards', async ({ page }) => {
  await page.goto('/certs');
  const verified = (certData.certs as { verifyUrl?: string }[]).filter((cert) => cert.verifyUrl);
  await expect(page.locator('.cert-card')).toHaveCount(verified.length);
  await expect(page.getByText('[Certificate name]')).toHaveCount(0);
});

test('book: keeps the Cal.com embed and the email fallback, with no invented slots', async ({ page }) => {
  await page.goto('/book');
  await expect(page.locator('iframe[src*="cal.com"]')).toHaveCount(1);
  await expect(page.locator('footer a[href^="mailto:"]')).toHaveCount(1);
  await expect(page.getByText('[day]')).toHaveCount(0);
});

test('404: the missing-step mark is a labelled image', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(page.getByRole('img', { name: /fourth step missing/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Home', exact: true })).toBeVisible();
});

test('speak: renders the 4 talks, all 4 Facebook links, and the booking embed', async ({ page }) => {
  await page.goto('/speak');

  // 4 talks rendered
  await expect(page.locator('.talk')).toHaveCount(4);

  // Internal companion note link stays in-tab
  const noteLink = page.locator('.talk-links a[href="/notes/pre-push-safety"]');
  await expect(noteLink).toHaveCount(1);
  await expect(noteLink).not.toHaveAttribute('target', '_blank');

  // All 4 Facebook links present
  for (const id of ['1CSXKPkPH1', '1FjSLSEHXb', '1EJGSuw22s', '1AHyyud1fw']) {
    await expect(page.locator(`.talk-links a[href*="${id}"]`)).toHaveCount(1);
  }

  const regionHead = page.locator('.book-embed .region-head');
  await expect(regionHead).toContainText('Let’s talk');
  await expect(regionHead.locator('a')).toHaveAttribute('href', /cal.com\/kuyacarlo/);
  await expect(regionHead.locator('a')).toHaveText('open cal.com/kuyacarlo');

  // Non-zero horizontal padding and a 2px bottom rule on the region head
  const paddingLeft = await regionHead.evaluate((el) => getComputedStyle(el).paddingLeft);
  const paddingRight = await regionHead.evaluate((el) => getComputedStyle(el).paddingRight);
  expect(parseInt(paddingLeft, 10)).toBeGreaterThan(0);
  expect(parseInt(paddingRight, 10)).toBeGreaterThan(0);
  expect(await regionHead.evaluate((el) => getComputedStyle(el).borderBottomWidth)).toBe('2px');

  // No left border on .book-embed (only the region-head carries the bottom rule)
  const bookEmbed = page.locator('.book-embed');
  expect(await bookEmbed.evaluate((el) => getComputedStyle(el).borderLeftWidth)).toBe('0px');

  // Exactly one Cal.com iframe
  await expect(page.locator('iframe[src*="cal.com"]')).toHaveCount(1);
});
