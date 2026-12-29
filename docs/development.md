# Development notes

## Who the site is for

Readers, event organizers, and anyone exploring the projects and their source material.

## Keeping pages in sync

Keep the project pages, homepage links, `sitemap.xml` and `llms.txt` in sync.

## Tests

The browser smoke, accessibility, and mobile timing checks use Node.js 20 and Python 3:

```sh
npm ci
npx playwright install chromium
npm test
```

## Link check

`npm run check:links` checks portfolio routes, anchors, and external URLs.
Pass `-- --report link-check-report.md` or `-- --json link-check-report.json` to save the result.
External sites can block automated requests even when their links work in a browser.
Verify reported failures before changing a link.
