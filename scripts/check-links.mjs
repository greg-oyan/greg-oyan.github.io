import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const origin = 'https://greg-oyan.github.io';
const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };

function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (entity, token) => {
    if (token[0] !== '#') return entities[token.toLowerCase()];
    const hex = token[1]?.toLowerCase() === 'x';
    const code = Number.parseInt(token.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

function* htmlTags(html) {
  const pattern = /<!--[\s\S]*?-->|<([a-z][\w:-]*)\b((?:"[^"]*"|'[^']*'|[^'">])*?)>|<\/(script|style)\s*>/gi;
  let rawText;
  for (const [, name, contents, closing] of html.matchAll(pattern)) {
    if (closing && closing.toLowerCase() === rawText) rawText = undefined;
    if (!name || rawText) continue;
    const tag = name.toLowerCase();
    if (tag === 'script' || tag === 'style') rawText = tag;
    const attrs = new Map();
    for (const [, key, double, single, unquoted] of contents.matchAll(/([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=`<>]+)))?/g)) {
      attrs.set(key.toLowerCase(), decodeEntities(double ?? single ?? unquoted ?? ''));
    }
    yield [tag, attrs];
  }
}

function* linksIn(source, text) {
  if (source.endsWith('.html')) {
    for (const [tag, attrs] of htmlTags(text)) {
      const hints = attrs.get('rel')?.toLowerCase().split(/\s+/) ?? [];
      if (!(tag === 'link' && hints.some(hint => hint === 'preconnect' || hint === 'dns-prefetch'))) {
        if (attrs.has('href')) yield attrs.get('href');
      }
      if (attrs.has('src')) yield attrs.get('src');
      if (tag === 'meta' && ['og:url', 'og:image'].includes(attrs.get('property')) && attrs.has('content')) {
        yield attrs.get('content');
      }
    }
  } else if (source === 'sitemap.xml') {
    for (const [, link] of text.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) yield decodeEntities(link);
  } else {
    const pattern = /\]\(\s*(?:<([^>\r\n]+)>|((?:[^\s()]|\([^()\r\n]*\))+))|<(https?:\/\/[^<>\s]+|mailto:[^<>\s]+)>|(?<![\w/"'(])https?:\/\/[^<>\s\])]+/gi;
    for (const [match, angle, destination, autolink] of text.matchAll(pattern)) {
      yield decodeEntities(angle ?? destination ?? autolink ?? match.replace(/[.,;!?]+$/, ''));
    }
  }
}

async function fileInfo(path) {
  try {
    return await stat(path);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

async function localFile(pathname) {
  const path = resolve(root, `.${pathname}`);
  const fromRoot = relative(root, path);
  if (isAbsolute(fromRoot) || fromRoot === '..' || fromRoot.startsWith(`..${sep}`)) return null;
  const info = await fileInfo(path);
  if (info?.isDirectory()) {
    const index = resolve(path, 'index.html');
    return (await fileInfo(index))?.isFile() ? index : null;
  }
  return !pathname.endsWith('/') && info?.isFile() ? path : null;
}

async function classify(link, source) {
  let url;
  try {
    url = new URL(link, `${origin}/${source.replace(/index\.html$/, '')}`);
  } catch {
    return { type: 'invalid', url: link, error: 'Invalid URL' };
  }
  if (url.protocol === 'mailto:') return { type: 'mailto', url: url.href };
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.origin === origin) {
    const relativeLink = !/^(?:[a-z][\w+.-]*:|\/\/)/i.test(link);
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return { type: 'internal', url: url.href, error: 'Invalid path encoding' };
    }
    if (pathname.includes('\0')) return { type: 'internal', url: url.href, error: 'Invalid path encoding' };
    const file = await localFile(pathname);
    if (relativeLink || pathname === '/' || /^\/projects(?:\/|$)/.test(pathname) || file) {
      return { type: 'internal', url: url.pathname + url.hash, file, hash: url.hash };
    }
  }
  url.hash = '';
  return { type: 'external', url: url.href };
}

async function checkInternal({ file, hash }) {
  if (!file) return 'Target file or route does not exist';
  if (!hash) return null;
  let id;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    return 'Invalid fragment encoding';
  }
  if (extname(file).toLowerCase() === '.html') {
    for (const [, attrs] of htmlTags(await readFile(file, 'utf8'))) {
      if (attrs.get('id') === id) return null;
    }
  }
  return 'Fragment ID not found in target HTML';
}

function checkMailto(link) {
  try {
    const recipients = decodeURIComponent(new URL(link).pathname).split(',');
    if (recipients.every(address => /^[^\s@<>:,/?#]+@[^\s@<>:,/?#]+$/.test(address))) return null;
  } catch {
    return 'Invalid mailto syntax';
  }
  return 'Invalid mailto syntax';
}

async function checkHttp(url) {
  let error;
  for (let attempt = 0; attempt < 3; attempt++) {
    const options = {
      method: 'HEAD',
      headers: { 'User-Agent': 'greg-oyan.github.io weekly link check (+https://github.com/greg-oyan/greg-oyan.github.io)' },
      signal: AbortSignal.timeout(15_000),
    };
    try {
      let response = await fetch(url, options);
      if ([403, 405, 501].includes(response.status)) {
        response = await fetch(url, { ...options, method: 'GET' });
        await response.body?.cancel();
      }
      if (response.ok) return null;
      if (response.status === 999 && ['linkedin.com', 'www.linkedin.com'].includes(new URL(response.url).hostname)) {
        return { warning: 'HTTP 999 (LinkedIn blocks automated requests; verify in a browser)' };
      }
      error = `HTTP ${response.status}`;
    } catch (cause) {
      error = cause.name === 'TimeoutError' ? 'Request timed out' : cause.cause?.code ?? cause.message;
    }
    if (attempt < 2) await delay(500 * 2 ** attempt);
  }
  return { error: `${error} after 3 attempts` };
}

const { values } = parseArgs({ options: { json: { type: 'string' }, report: { type: 'string' } } });
const projects = await readdir(resolve(root, 'projects'), { withFileTypes: true });
const guides = await Promise.all(projects.filter(entry => entry.isDirectory()).map(async ({ name }) => {
  const source = `projects/${name}/index.html`;
  return (await fileInfo(resolve(root, source)))?.isFile() ? source : null;
}));
const sources = [
  'index.html',
  ...guides.filter(Boolean).sort(),
  'sitemap.xml',
  'llms.txt',
];
const checks = new Map();
for (const source of sources) {
  for (const rawLink of linksIn(source, await readFile(resolve(root, source), 'utf8'))) {
    const link = await classify(rawLink.trim(), source);
    if (!link) continue;
    const key = `${link.type} ${link.url}`;
    if (!checks.has(key)) checks.set(key, { ...link, sources: new Set() });
    checks.get(key).sources.add(source);
  }
}

const counts = { internal: 0, external: 0, mailto: 0, invalid: 0 };
const broken = [];
const warnings = [];
const links = [...checks.values()];
for (let offset = 0; offset < links.length; offset += 4) {
  const results = await Promise.all(links.slice(offset, offset + 4).map(async link => {
    counts[link.type]++;
    const result = link.type === 'external'
      ? await checkHttp(link.url)
      : { error: link.error ?? (link.type === 'internal' ? await checkInternal(link) : checkMailto(link.url)) };
    if (!result?.error && !result?.warning) return null;
    return { type: link.type, url: link.url, ...result, sources: [...link.sources] };
  }));
  broken.push(...results.filter(result => result?.error));
  warnings.push(...results.filter(result => result?.warning));
}

const summary = `Checked ${counts.internal} internal, ${counts.external} external and ${counts.mailto} mailto links`
  + `${counts.invalid ? ` (${counts.invalid} invalid URLs)` : ''}; ${broken.length} broken.`
  + (warnings.length ? ` ${warnings.length} warning${warnings.length === 1 ? '' : 's'}.` : '');
const detail = ({ url, error, warning, sources }) => `${warning ? 'Warning: ' : ''}${url}: ${error ?? warning} (in ${sources.join(', ')})`;
console.log(summary);
for (const link of [...broken, ...warnings]) console.log(detail(link));

if (values.json) await writeFile(values.json, `${JSON.stringify({ counts, broken, warnings }, null, 2)}\n`);
if (values.report) {
  const escape = text => text.replace(/[\\`*_{}[\]()<>#!|]/g, '\\$&');
  const lines = ['# Weekly link check', '', summary, ...[...broken, ...warnings].map(link => `- ${escape(detail(link))}`)];
  await writeFile(values.report, `${lines.join('\n')}\n`);
}
if (broken.length) process.exitCode = 1;
