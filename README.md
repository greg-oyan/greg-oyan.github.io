# Greg Oyan

[Personal website](https://greg-oyan.github.io/) by Greg Oyan. Serve the repository root as static HTML. Keep the project pages, homepage links, sitemap and llms.txt in sync.

## What this is

A static portfolio with links to Greg Oyan's writing, speaking, and project guides.

## Who it's for

Readers, event organizers, and anyone exploring the projects and their source material.

## Preview

![Portfolio homepage](assets/portfolio-preview.png)

## Running locally & testing

Serve the site with `python3 -m http.server 8000` and open
<http://localhost:8000/>. No build is needed.

To run the browser smoke, accessibility, and mobile timing checks, use Node.js 20
and Python 3:

```sh
npm ci
npx playwright install chromium
npm test
```

Run `npm run check:links` to check portfolio routes, anchors, and external URLs.
Pass `-- --report link-check-report.md` or `-- --json link-check-report.json` to save the result.

## Limits

The portfolio has no backend, accounts, or stored visitor data. Linked projects
are maintained separately. External sites can block automated requests even when
their links work in a browser; verify reported failures before changing a link.
