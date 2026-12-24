const { execFile } = require('node:child_process');
const { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { promisify } = require('node:util');
const { expect, test: base } = require('@playwright/test');

const exec = promisify(execFile);
const test = base.extend({
  portfolio: async ({}, use) => {
    const root = await mkdtemp(join(tmpdir(), 'portfolio-link-check-'));
    const write = (path, text) => writeFile(join(root, path), text);
    try {
      await mkdir(join(root, 'scripts'));
      await mkdir(join(root, 'projects', 'guide'), { recursive: true });
      await copyFile(join(__dirname, '../scripts/check-links.mjs'), join(root, 'scripts/check-links.mjs'));
      await Promise.all(['index.html', 'projects/guide/index.html', 'sitemap.xml', 'llms.txt'].map(file => write(file, '')));
      const run = async (...nodeArgs) => {
        const { stdout, code } = await exec(process.execPath, [
          ...nodeArgs, 'scripts/check-links.mjs', '--json', 'report.json', '--report', 'report.md',
        ], { cwd: root }).catch(error => {
          if (error.code !== 1 || error.stderr) throw error;
          return error;
        });
        const json = JSON.parse(await readFile(join(root, 'report.json'), 'utf8'));
        const markdown = await readFile(join(root, 'report.md'), 'utf8');
        return { status: code ?? 0, stdout, json, markdown };
      };
      await use({ write, run });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  },
  http: async ({}, use) => {
    const requests = [];
    const server = createServer((request, response) => {
      const { method, url } = request;
      requests.push({ method, url, agent: request.headers['user-agent'] });
      if (url === '/fallback') response.statusCode = method === 'HEAD' ? 405 : 200;
      if (url === '/missing') response.statusCode = 404;
      if (url === '/retry' && requests.filter(request => request.url === url).length < 3) response.statusCode = 503;
      response.end();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      await use({ origin: `http://127.0.0.1:${server.address().port}`, requests });
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
  },
});

test('link checker resolves local links and retries HTTP without doubling duplicate checks', async ({ portfolio, http }) => {
  const publishedGuide = 'https://greg-oyan.github.io/projects/guide/#some%20id';
  await portfolio.write('index.html', `
    <a href="${publishedGuide}">Guide</a><a href="mailto:reader@example.org">Contact</a>
    <a href="${http.origin}/fallback">External</a>
    <!-- <a href="/not-a-link">Comment</a> -->
    <script>const example = '<a href="/not-a-link">Script</a>';</script>
  `);
  await portfolio.write('projects/guide/index.html', '<h1 id="some&#32;id">Guide</h1><a href="../../">Home</a>');
  await portfolio.write('sitemap.xml', `<urlset><url><loc>${publishedGuide}</loc></url></urlset>`);
  await portfolio.write('llms.txt', `[Guide](/projects/guide/#some%20id) [External](${http.origin}/retry)`);

  const result = await portfolio.run();
  expect(result.status).toBe(0);
  expect(result.json).toEqual({ counts: { internal: 2, external: 2, mailto: 1, invalid: 0 }, broken: [], warnings: [] });
  expect(http.requests.filter(request => request.url === '/fallback').map(request => request.method)).toEqual(['HEAD', 'GET']);
  expect(http.requests.filter(request => request.url === '/retry').map(request => request.method)).toEqual(['HEAD', 'HEAD', 'HEAD']);
  expect(http.requests.every(({ agent }) => agent.includes('weekly link check'))).toBe(true);
});

test('link checker succeeds when no sources contain links', async ({ portfolio }) => {
  const result = await portfolio.run();
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('Checked 0 internal, 0 external and 0 mailto links; 0 broken.');
});

test('link checker exits nonzero and writes reports of missing targets, anchors, and invalid mailto links', async ({ portfolio, http }) => {
  await portfolio.write('index.html', `
    <a href="/projects/missing/">Missing guide</a><a href="#missing">Missing ID</a>
    <a href="mailto:invalid">Invalid address</a><a href="${http.origin}/missing">Missing external page</a>
  `);
  const result = await portfolio.run();
  expect(result.status).toBe(1);
  expect(result.json.broken.map(({ error }) => error)).toEqual([
    'Target file or route does not exist',
    'Fragment ID not found in target HTML',
    'Invalid mailto syntax',
    'HTTP 404 after 3 attempts',
  ]);
  expect(result.json.broken.every(({ sources }) => sources.join() === 'index.html')).toBe(true);
  expect(result.markdown).toContain('Checked 2 internal, 1 external and 1 mailto links; 4 broken.');
  expect(result.markdown).toContain('HTTP 404 after 3 attempts');
});

test('only HTTP 999 from either LinkedIn hostname is a warning', async ({ portfolio }) => {
  await portfolio.write('mock-http.mjs', `
    globalThis.fetch = async (url, { method }) => {
      const { hostname, pathname } = new URL(url);
      const status = pathname === '/missing' ? 404
        : hostname === 'www.linkedin.com' && method === 'HEAD' ? 405 : 999;
      return { url, status, ok: false };
    };
  `);
  const linkedin = `
    <a href="https://linkedin.com/in/example">LinkedIn</a>
    <a href="https://www.linkedin.com/in/example">LinkedIn</a>
  `;
  await portfolio.write('index.html', linkedin);
  const warned = await portfolio.run('--import=./mock-http.mjs');
  expect(warned.status).toBe(0);
  expect(warned.json.broken).toEqual([]);
  expect(warned.json.warnings.map(({ url }) => url)).toEqual([
    'https://linkedin.com/in/example',
    'https://www.linkedin.com/in/example',
  ]);
  expect(warned.stdout).toContain('0 broken. 2 warnings.');
  expect(warned.markdown).toContain('Warning: https://linkedin.com/in/example: HTTP 999');

  await portfolio.write('index.html', linkedin + `
    <a href="https://linkedin.com/missing">Missing LinkedIn page</a>
    <a href="https://subdomain.linkedin.com/in/example">Different hostname</a>
  `);
  const failed = await portfolio.run('--import=./mock-http.mjs');
  expect(failed.status).toBe(1);
  expect(failed.json.broken.map(({ error }) => error)).toEqual([
    'HTTP 404 after 3 attempts',
    'HTTP 999 after 3 attempts',
  ]);
});
