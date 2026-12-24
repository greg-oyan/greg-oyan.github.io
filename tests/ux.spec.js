const AxeBuilder = require('@axe-core/playwright').default;
const { expect, test } = require('@playwright/test');

const guide = '/projects/tech-fluency/';
const guides = [guide, ...['Assumptions_Essay', 'argus', 'decision-engine', 'lunar-gateway',
  'project-echoes', 'prophetic_timeline', 'the-pauline-witness'].map(slug => '/projects/' + slug + '/')];

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test.describe(`${viewport.width}px UX`, () => {
    test.use({ viewport, isMobile: viewport.width === 390, hasTouch: viewport.width === 390, reducedMotion: 'reduce' });

    test('keyboard skips to main; header targets, hero and card grids fit the viewport', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
      await expect(page.getByRole('navigation')).toBeInViewport();
      await expect(page.locator('blockquote')).toBeInViewport();
      await page.keyboard.press('Tab');
      await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.locator('main #main-content')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.getByRole('link', { name: 'Get in touch' })).toBeFocused();
      for (const grid of ['.feature-grid', '.questions']) {
        const columns = await page.locator(grid).evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
        expect(columns).toBe(viewport.width === 390 ? 1 : 2);
      }
      for (const target of await page.locator('nav a, .controls button').all()) {
        const { width, height } = await target.boundingBox();
        expect(width).toBeGreaterThanOrEqual(44);
        expect(height).toBeGreaterThanOrEqual(44);
      }
    });

    test('theme follows the system, persists across routes, and updates browser chrome', async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.goto('/');
      const root = page.locator('html');
      await expect(root).toHaveAttribute('data-theme', 'dark');
      await expect(page.getByRole('button', { name: 'Light mode' })).toHaveAttribute('aria-pressed', 'true');
      await page.emulateMedia({ colorScheme: 'light' });
      await expect(root).toHaveAttribute('data-theme', 'light');
      await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#faf8f6');
      await page.getByRole('button', { name: 'Dark mode' }).click();
      await expect(root).toHaveAttribute('data-theme', 'dark');
      await page.goto(guide);
      await expect(root).toHaveAttribute('data-theme', 'dark');
      await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#120c0d');
      await page.reload();
      await expect(root).toHaveAttribute('data-theme', 'dark');
    });

    test('unavailable storage does not block theme or navigation', async ({ page }) => {
      await page.addInitScript(() => {
        for (const method of ['getItem', 'setItem']) {
          Storage.prototype[method] = () => { throw new DOMException('Storage disabled', 'SecurityError'); };
        }
      });
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto(guide);
      await page.getByRole('button', { name: 'Dark mode' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await page.getByRole('link', { name: 'Greg Oyan / Projects' }).click();
      await expect(page).toHaveURL('/#work');
    });

    test('search opens by keyboard, filters, announces counts, and opens local guides', async ({ page }) => {
      await page.goto('/');
      await page.keyboard.press('Control+k');
      const dialog = page.getByRole('dialog', { name: 'Search' });
      const input = dialog.getByRole('searchbox');
      await expect(input).toBeFocused();
      await expect(dialog.locator('[aria-live]')).toHaveText('18 results');
      await input.fill('nontech tm');
      const result = dialog.getByRole('link', { name: 'How can a nontechnical team evaluate an AI product?' });
      await expect(result).toHaveAttribute('href', guide);
      await page.keyboard.press('ArrowDown');
      await expect(result).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(input).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(guide);
    });

    test('search finds guides by project name as well as question', async ({ page }) => {
      await page.goto(guide);
      await page.getByRole('button', { name: 'Search' }).click();
      const dialog = page.getByRole('dialog', { name: 'Search' });
      const input = dialog.getByRole('searchbox');
      for (const [name, question, href] of [
        ['Argus', 'What makes an unusual light curve worth investigating?', '/projects/argus/'],
        ['Project Echoes', 'When do two biblical passages echo each other?', '/projects/project-echoes/'],
      ]) {
        await input.fill(name);
        const link = dialog.getByRole('link', { name: question, exact: true });
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('href', href);
      }
      await input.fill('Echoes');
      await expect(dialog.getByRole('link').first()).toHaveText('When do two biblical passages echo each other?');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL('/projects/project-echoes/');
    });

    test('clicking blank result-list padding leaves search open', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: 'Search' }).click();
      const dialog = page.getByRole('dialog', { name: 'Search' });
      await dialog.getByRole('list').click({ position: { x: 2, y: 2 } });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('link', { name: 'Work', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL('/#work');
    });

    test('search recovers from no results and restores focus; shortcuts ignore typing', async ({ page }) => {
      await page.goto(guide);
      const search = page.getByRole('button', { name: 'Search' });
      await search.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Search' });
      const input = dialog.getByRole('searchbox');
      await input.fill('zzzzzzz');
      await expect(dialog.getByText('No matching items')).toBeVisible();
      await expect(dialog.locator('[aria-live]')).toHaveText('0 results');
      await dialog.getByRole('button', { name: 'Clear' }).click();
      await expect(input).toBeFocused();
      await expect(dialog.locator('[aria-live]')).toHaveText('18 results');
      await page.keyboard.press('?');
      await expect(input).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
      await expect(search).toBeFocused();
      await page.keyboard.press('?');
      await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(search).toBeFocused();
    });

    test('print keeps the page copy and hides interactive chrome', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: 'Search' }).click();
      await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
      await expect(page.locator('dialog[open]')).toBeHidden();
      await expect(page.locator('canvas, nav, .controls, .skip-link')).toHaveCount(4);
      for (const chrome of await page.locator('canvas, nav, .controls, .skip-link').all()) {
        await expect(chrome).toBeHidden();
      }
      await expect(page.locator('blockquote')).toBeVisible();
      await expect(page.locator('body')).toHaveCSS('color', 'rgb(0, 0, 0)');
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    });

    for (const colorScheme of ['light', 'dark']) {
      test(`${colorScheme} pages and dialogs have no blocking axe violations`, async ({ page }) => {
        await page.emulateMedia({ colorScheme });
        const check = async () => {
          const { violations } = await new AxeBuilder({ page }).analyze();
          expect(violations.filter(({ impact }) => ['serious', 'critical'].includes(impact))).toEqual([]);
        };
        for (const path of ['/', ...guides]) {
          await page.goto(path);
          await check();
        }
        await page.getByRole('button', { name: 'Search' }).click();
        await check();
        await page.keyboard.press('Escape');
        await page.keyboard.press('?');
        await check();
      });
    }
  });
}
