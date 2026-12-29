const { expect, test } = require('@playwright/test');

const origin = 'https://greg-oyan.github.io';
const substack = 'https://gregoryoyan.substack.com';
const guides = [
  ['tech-fluency', 'How can a nontechnical team evaluate an AI product?', 'Technical Fluency for Non-Engineers', 3, true],
  ['the-pauline-witness', 'How do we know what Paul taught?', 'The Pauline Witness', 2, false],
  ['prophetic_timeline', 'What does a biblical timeline assume?', 'The Prophetic Timeline', 2, false],
  ['project-echoes', 'When do two biblical passages echo each other?', 'Project Echoes', 2, false],
  ['Assumptions_Essay', 'Where did your mental picture of the past come from?', 'What Do You See?', 2, true],
  ['decision-engine', 'How often are your 80% forecasts right?', 'Decision Friction Engine', 2, false],
  ['lunar-gateway', 'How do cost and schedule fit together in a lunar program?', 'Lunar Gateway Application Ecosystem', 2, true],
  ['argus', 'What makes an unusual light curve worth investigating?', 'Argus', 2, true],
  ['evidence-ledger', 'Does a document back up its own claims?', 'Evidence Ledger', 3, 'https://evidence-ledger-woad.vercel.app'],
];

async function expectLink(scope, name, href) {
  const link = scope.getByRole('link', { name, exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', href);
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test.describe(`${viewport.width}px baseline`, () => {
    test.use({ viewport, isMobile: viewport.width === 390, hasTouch: viewport.width === 390 });

    test('homepage surfaces the existing writing, featured work, project guides and contact paths', async ({ page }) => {
      expect((await page.goto('/')).status()).toBe(200);

      const navigation = page.getByRole('navigation');
      for (const name of ['Speaking', 'Writing', 'Work', 'About', 'Contact']) {
        await expectLink(navigation, name, '#' + name.toLowerCase());
      }
      await expect(page.locator('blockquote')).toHaveText('“Together, in fellowship, we can light up a darkened society.”');

      const writing = page.locator('#writing');
      await expectLink(writing, 'The Middle Must Get Louder', substack + '/p/the-middle-must-get-louder');
      await expectLink(writing, 'AI, Truth, and the Christian Imagination', substack + '/p/ai-truth-and-the-christian-imagination');
      await expectLink(writing, 'Are We Bad Samaritans?', substack + '/p/are-we-bad-samaritans');
      await expectLink(writing, 'Read The Good Return', substack);

      const work = page.locator('#work');
      await expectLink(work, 'Lunar Gateway', origin + '/lunar-gateway/');
      await expectLink(work, 'An Interactive Essay About Assumptions', origin + '/Assumptions_Essay/');
      await expect(work.getByRole('heading', { name: 'Explore projects by question', exact: true })).toBeVisible();
      for (const [slug, question] of guides) {
        await expectLink(work, question, origin + '/projects/' + slug + '/');
      }

      await expect(page.locator('#about').getByText(
        'I’m an AI and analytics consultant in San Diego, where I lead a team and train people to put AI to work. Outside of work, I’m a husband, father, and dedicated Christian.',
        { exact: true },
      )).toBeVisible();

      const contact = page.locator('#contact');
      await expectLink(contact, 'gregory.oyan@gmail.com', 'mailto:gregory.oyan@gmail.com');
      await expectLink(contact, 'LinkedIn', 'https://www.linkedin.com/in/gregory-oyan-27150a110/');
      await expectLink(contact, 'GitHub', 'https://github.com/greg-oyan');
      await expectLink(contact, 'Substack', substack);
    });

    for (const [slug, question, name, paragraphs, hasProject] of guides) {
      test(`/projects/${slug}/ retains its guide content and destinations`, async ({ page }) => {
        expect((await page.goto(`/projects/${slug}/`)).status()).toBe(200);
        const main = page.getByRole('main');
        await expect(main.getByRole('heading', { level: 1, name: question, exact: true })).toBeVisible();
        await expect(main.getByRole('heading', { level: 2, name, exact: true })).toBeVisible();
        const copy = main.getByRole('paragraph');
        await expect(copy).toHaveCount(paragraphs);
        for (const paragraph of await copy.all()) {
          await expect(paragraph).toBeVisible();
          await expect(paragraph).toHaveText(/\S/);
        }
        await expectLink(page, 'Greg Oyan / Projects', '/#work');

        const footer = page.locator('footer');
        await expectLink(footer, 'Read the source and documentation', 'https://github.com/greg-oyan/' + slug);
        if (hasProject) {
          await expectLink(footer, 'Open the project', typeof hasProject === 'string' ? hasProject : origin + '/' + slug + '/');
        } else {
          await expect(footer.getByRole('link', { name: 'Open the project', exact: true })).toHaveCount(0);
        }
      });
    }
  });
}
