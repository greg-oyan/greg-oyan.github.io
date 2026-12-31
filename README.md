# Greg Oyan

The source for my personal website, with links to my writing, speaking and projects.

**Live link:** https://greg-oyan.github.io/

![The homepage: the name Greg Oyan, section tabs and a quote above red lines on a dark background](docs/screenshot.png)

## What it does

- Links to essays from The Good Return.
- Invites speaking requests and gives contact links.
- Features projects and gives each listed project guide its own page.
- Offers keyboard search (Ctrl+K or Cmd+K) and a shortcut list (?).

## Why it matters

Writing, speaking and projects sit in one place, so a visitor does not have to hunt through several accounts. Project pages say what each project asks and link to the source.

## Status

- **Works:** the homepage and project pages are live, in a dark design that works on phones and desktops.
- **Not yet:** search has no visible button, so it cannot be opened on a touch device.

## Run it locally

You need Git and Python 3. No build step is needed.

```sh
git clone https://github.com/greg-oyan/greg-oyan.github.io.git
cd greg-oyan.github.io
python3 -m http.server 8000
```

Open <http://localhost:8000/>. To run the tests, you also need Node.js 20:

```sh
npm ci
npx playwright install chromium
npm test
npm run check:links
```

See [development notes](docs/development.md) for more.

## Limits, credits, license

- **Limits:** there is no backend, account system or stored visitor data. Linked projects are maintained separately.
- **Credits:** the homepage loads the Geist typeface from Google Fonts. Tests use Playwright and axe. See [CITATION.cff](CITATION.cff) to cite this work.
- **License:** no license file has been added yet.
- **Site:** https://greg-oyan.github.io/

## Project Echoes

`project-echoes/` is a copy of the `site/` folder in [greg-oyan/project-echoes](https://github.com/greg-oyan/project-echoes). Change it there, then copy it here.
