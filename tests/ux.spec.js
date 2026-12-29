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
      for (const grid of ['.feature-grid']) {
        const columns = await page.locator(grid).evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
        expect(columns).toBe(viewport.width === 390 ? 1 : 2);
      }
      for (const target of await page.locator('nav a, .controls button:visible').all()) {
        const { width, height } = await target.boundingBox();
        expect(width).toBeGreaterThanOrEqual(44);
        expect(height).toBeGreaterThanOrEqual(44);
      }
    });

    test('dark is the default on any device and a saved theme persists across routes', async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto('/');
      const root = page.locator('html');
      const themeButton = page.locator('[data-theme-toggle]');
      await expect(root).toHaveAttribute('data-theme', 'dark');
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 12, 13)');
      await expect(themeButton).toHaveAccessibleName('Light mode');
      await page.getByRole('button', { name: 'Light mode' }).click();
      await expect(root).toHaveAttribute('data-theme', 'light');
      await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#faf8f6');
      await page.goto(guide);
      await expect(root).toHaveAttribute('data-theme', 'light');
      await page.reload();
      await expect(root).toHaveAttribute('data-theme', 'light');
      await themeButton.press('Enter');
      await expect(root).toHaveAttribute('data-theme', 'dark');
      expect(await page.evaluate(() => localStorage.getItem('greg-oyan-theme'))).toBe('dark');
    });

    test('the top of each page has no search, theme or shortcut buttons', async ({ page }) => {
      for (const path of ['/', ...guides]) {
        await page.goto(path);
        await expect(page.locator('header button, header kbd')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Search' })).toHaveCount(0);
        const help = page.getByRole('button', { name: 'Keyboard shortcuts' });
        if (viewport.width === 390) await expect(help).toBeHidden();
        else await expect(help).toBeVisible();
      }
    });

    test('background lines stay below the quote on phones', async ({ page }) => {
      test.skip(viewport.width !== 390);
      for (const width of [320, 390, 767]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto('/');
        const quote = await page.locator('blockquote').boundingBox();
        const lines = await page.locator('#hero canvas').boundingBox();
        expect(lines.y).toBeGreaterThanOrEqual(quote.y + quote.height);
        expect(lines.height).toBeGreaterThan(400);
      }
    });

    test('unavailable storage does not block theme or navigation', async ({ page }) => {
      await page.addInitScript(() => {
        for (const method of ['getItem', 'setItem']) {
          Storage.prototype[method] = () => { throw new DOMException('Storage disabled', 'SecurityError'); };
        }
      });
      await page.goto(guide);
      await page.getByRole('button', { name: 'Light mode' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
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

    test('keyboard wraps between search input and results and opens a same-page anchor', async ({ page }) => {
      await page.goto('/');
      await page.keyboard.press('Meta+k');
      const dialog = page.getByRole('dialog', { name: 'Search' });
      const input = dialog.getByRole('searchbox');
      const first = dialog.getByRole('link').first();
      const last = dialog.getByRole('link').last();
      await expect(input).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(last).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(input).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(first).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(input).toBeFocused();
      await input.fill('Work');
      await page.keyboard.press('ArrowDown');
      await expect(dialog.getByRole('link', { name: 'Work', exact: true })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL('/#work');
      await page.keyboard.press('Tab');
      await expect(page.locator('#work').getByRole('link', { name: 'Lunar Gateway', exact: true })).toBeFocused();
    });

    test('search finds guides by project name as well as question', async ({ page }) => {
      await page.goto(guide);
      await page.keyboard.press('Control+k');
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
      await page.keyboard.press('Control+k');
      const dialog = page.getByRole('dialog', { name: 'Search' });
      await dialog.getByRole('list').click({ position: { x: 2, y: 2 } });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('link', { name: 'Work', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL('/#work');
    });

    test('search recovers from no results and restores focus; shortcuts ignore typing', async ({ page }) => {
      await page.goto(guide);
      const opener = page.getByRole('link', { name: 'Greg Oyan / Projects' });
      await opener.focus();
      await page.keyboard.press('Control+k');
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
      await expect(opener).toBeFocused();
      await page.keyboard.press('?');
      await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(opener).toBeFocused();
    });

    test('search starts at the top after changing the query, clearing or reopening', async ({ page }) => {
      await page.goto('/');
      await page.keyboard.press('Control+k');
      const dialog = page.getByRole('dialog', { name: 'Search' });
      const input = dialog.getByRole('searchbox');
      const results = dialog.getByRole('list');
      const scrollToLastResult = async () => {
        await page.keyboard.press('ArrowUp');
        await expect(dialog.getByRole('link').last()).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(input).toBeFocused();
        await expect.poll(() => results.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
      };
      await scrollToLastResult();
      await input.fill('e');
      await expect.poll(() => results.evaluate(el => el.scrollTop)).toBe(0);
      await scrollToLastResult();
      await input.fill('zzzzz');
      await dialog.getByRole('button', { name: 'Clear' }).click();
      await expect.poll(() => results.evaluate(el => el.scrollTop)).toBe(0);
      await scrollToLastResult();
      await page.keyboard.press('Escape');
      await page.keyboard.press('Control+k');
      await expect.poll(() => results.evaluate(el => el.scrollTop)).toBe(0);
    });

    test('print keeps the page copy and hides interactive chrome', async ({ page }) => {
      await page.goto('/');
      await page.keyboard.press('Control+k');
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

    test('homepage skip, writing, and email links have at least 44px touch targets', async ({ page }) => {
      await page.goto('/');
      await page.keyboard.press('Tab');
      const skip = page.getByRole('link', { name: 'Skip to main content' });
      await expect(skip).toBeFocused();
      await expect(skip).toHaveCSS('outline-style', 'solid');
      for (const link of [skip, ...await page.locator('.writing-entry h3 a, .contact-email a').all()]) {
        const { width, height } = await link.boundingBox();
        expect(width, await link.textContent()).toBeGreaterThanOrEqual(44);
        expect(height, await link.textContent()).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });

    test('dialogs maintain contrast during their entrance animation', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.addInitScript(() => localStorage.setItem('greg-oyan-theme', 'light'));
      await page.addInitScript(() => {
        document.addEventListener('animationstart', ({ target }) => {
          if (!target.matches('dialog.overlay')) return;
          for (const animation of target.getAnimations()) {
            animation.pause();
            animation.currentTime = 50;
          }
        });
      });
      await page.goto('/');
      for (const [key, name] of [['Control+k', 'Search'], ['?', 'Keyboard shortcuts']]) {
        await page.keyboard.press(key);
        const dialog = page.getByRole('dialog', { name, exact: true });
        await expect.poll(() => dialog.evaluate(el => el.getAnimations().map(a => [a.playState, a.currentTime])))
          .toEqual([['paused', 50]]);
        await expect(dialog).toHaveCSS('opacity', '1');
        const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
        expect(violations).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(page.locator('body')).toBeFocused();
      }
    });

    for (const colorScheme of ['light', 'dark']) {
      test(`${colorScheme} pages and dialogs have no blocking axe violations`, async ({ page }) => {
        await page.addInitScript(theme => localStorage.setItem('greg-oyan-theme', theme), colorScheme);
        const check = async () => {
          const { violations } = await new AxeBuilder({ page }).analyze();
          expect(violations.filter(({ impact }) => ['serious', 'critical'].includes(impact))).toEqual([]);
        };
        for (const path of ['/', ...guides]) {
          await page.goto(path);
          await check();
        }
        await page.keyboard.press('Control+k');
        await check();
        await page.keyboard.press('Escape');
        await page.keyboard.press('?');
        await check();
      });
    }
  });
}
