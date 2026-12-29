const AxeBuilder = require('@axe-core/playwright').default;
const { expect, test } = require('@playwright/test');

const publicOrigin = 'https://greg-oyan.github.io';
const guides = [
  '/projects/Assumptions_Essay/',
  '/projects/argus/',
  '/projects/decision-engine/',
  '/projects/evidence-ledger/',
  '/projects/lunar-gateway/',
  '/projects/project-echoes/',
  '/projects/prophetic_timeline/',
  '/projects/tech-fluency/',
  '/projects/the-pauline-witness/',
];

test('homepage loads without browser errors', async ({ page }) => {
  const errors = [];
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', error => errors.push(error.message));

  expect((await page.goto('/')).status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: 'Greg Oyan' })).toBeVisible();
  await expect(page.getByRole('navigation')).toBeVisible();
  expect(errors).toEqual([]);
});

test('homepage navigation reaches each section', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  const navigation = page.getByRole('navigation');
  for (const name of ['Speaking', 'Writing', 'Work', 'About', 'Contact']) {
    const fragment = `#${name.toLowerCase()}`;
    await navigation.getByRole('link', { name, exact: true }).click();
    await expect(page).toHaveURL(`/${fragment}`);
    await expect(page.locator(fragment)).toBeInViewport();
  }
});

test('keyboard navigates from Work to a guide and back home', async ({ page, request }) => {
  // Serve the published absolute guide URLs from the checkout, not the deployed site.
  await page.route(`${publicOrigin}/**`, async route => {
    const url = new URL(route.request().url());
    await route.fulfill({ response: await request.get(url.pathname + url.search) });
  });
  await page.goto('/');

  const navigation = page.getByRole('navigation');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  for (const name of ['Speaking', 'Writing', 'Work']) {
    await page.keyboard.press('Tab');
    await expect(navigation.getByRole('link', { name, exact: true })).toBeFocused();
  }
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/#work');

  const firstGuide = page.locator('#work').getByRole('link', {
    name: 'How can a nontechnical team evaluate an AI product?',
  });
  await expect(firstGuide).toHaveAttribute('href', `${publicOrigin}/projects/tech-fluency/`);
  for (const link of await page.locator('#work').getByRole('link').all()) {
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    if (await link.getAttribute('href') === `${publicOrigin}/projects/tech-fluency/`) break;
  }
  await expect(firstGuide).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${publicOrigin}/projects/tech-fluency/`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Greg Oyan / Projects' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${publicOrigin}/#work`);
  await expect(page.getByRole('heading', { name: 'Work', exact: true })).toBeInViewport();
});

for (const guide of guides) {
  test(`${guide} has a heading and a link back to Work`, async ({ page }) => {
    expect((await page.goto(guide)).status()).toBe(200);
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    await expect(heading).toHaveText(/\S/);
    await expect(page.getByRole('link', { name: 'Greg Oyan / Projects' })).toHaveAttribute('href', '/#work');
  });
}

for (const path of ['/', ...guides]) {
  test(`${path} has no serious or critical axe violations`, async ({ page }) => {
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page }).analyze();
    const blocking = violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(node => node.target) }));
    expect(blocking).toEqual([]);
  });
}

test.describe('mid-range mobile loading', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('homepage hero text is readable within 2.5 seconds', async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: 1_600_000 / 8,
      uploadThroughput: 750_000 / 8,
      connectionType: 'cellular3g',
    });

    await page.goto('/', { waitUntil: 'commit' });
    const readable = await page.waitForFunction(() => {
      const hero = document.querySelector('#hero');
      if (!hero?.checkVisibility() || !performance.getEntriesByName('first-contentful-paint', 'paint').length) {
        return false;
      }
      const inViewport = element => {
        if (!element?.textContent.trim() || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
          return false;
        }
        const { top, right, bottom, left, width, height } = element.getBoundingClientRect();
        return width > 0 && height > 0 && top >= 0 && left >= 0 && bottom <= innerHeight && right <= innerWidth;
      };
      return inViewport(hero.querySelector('h1')) && inViewport(hero.querySelector('nav')) && performance.now();
    });
    const milliseconds = await readable.jsonValue();
    console.log(`Mobile hero readable in ${Math.round(milliseconds)} ms (390×844, 4× CPU, 150 ms latency)`);
    expect(milliseconds).toBeLessThan(2500);
  });
});
