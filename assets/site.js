{
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const key = 'greg-oyan-theme';
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  const themeButton = document.querySelector('[data-theme-toggle]');
  function applyTheme() {
    const theme = ['light', 'dark'].includes(saved) ? saved : system.matches ? 'dark' : 'light';
    document.querySelector('[name=theme-color]').content = theme === 'dark' ? '#120c0d' : '#faf8f6';
    themeButton.setAttribute('aria-pressed', theme === 'dark');
    themeButton.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
    if (root.dataset.theme === theme) return;
    root.dataset.theme = theme;
    document.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
  }
  applyTheme();
  themeButton.onclick = () => {
    saved = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(key, saved); } catch {}
    applyTheme();
  };
  system.addEventListener('change', applyTheme);

  const searchButton = document.querySelector('[data-search]');
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl+K';
  searchButton.querySelector('kbd').textContent = shortcut;
  const items = [
    ...['Speaking', 'Writing', 'Work', 'About', 'Contact'].map(title => [title, '/#' + title.toLowerCase()]),
    ...['The Middle Must Get Louder', 'AI, Truth, and the Christian Imagination', 'Are We Bad Samaritans?']
      .map(title => [title, 'https://gregoryoyan.substack.com/p/' + title.toLowerCase().replace(/[?,]/g, '').replaceAll(' ', '-')]),
    ['Lunar Gateway', 'https://greg-oyan.github.io/lunar-gateway/'],
    ['An Interactive Essay About Assumptions', 'https://greg-oyan.github.io/Assumptions_Essay/'],
    ...`tech-fluency|Technical Fluency for Non-Engineers|How can a nontechnical team evaluate an AI product?
the-pauline-witness|The Pauline Witness|How do we know what Paul taught?
prophetic_timeline|The Prophetic Timeline|What does a biblical timeline assume?
project-echoes|Project Echoes|When do two biblical passages echo each other?
Assumptions_Essay|What Do You See?|Where did your mental picture of the past come from?
decision-engine|Decision Friction Engine|How often are your 80% forecasts right?
lunar-gateway|Lunar Gateway Application Ecosystem|How do cost and schedule fit together in a lunar program?
argus|Argus|What makes an unusual light curve worth investigating?`.split('\n').map(row => row.split('|'))
      .map(([slug, name, title]) => [title, '/projects/' + slug + '/', name]),
  ];

  function modal(id, title, body, focus = '') {
    document.body.insertAdjacentHTML('beforeend', `<dialog class=overlay id=${id} aria-labelledby=${id}-title>
<div class=dialog-header><h2 id=${id}-title>${title}</h2><form method=dialog><button class=button ${focus}>Close</button></form></div>
${body}</dialog>`);
    return document.getElementById(id);
  }
  const search = modal('site-search', 'Search', `
<label class=search-label for=search-input>Search sections, writing, and projects</label>
<input class=search-input id=search-input role=searchbox autocomplete=off autofocus>
<p class=result-count aria-live=polite></p>
<ul class=results></ul>
<div class=search-empty hidden><p>No matching items</p><button class=button>Clear</button></div>`);
  const shortcuts = modal('site-shortcuts', 'Keyboard shortcuts', `<dl class=shortcut-list>${[
    [shortcut, 'Open search'], ['?', 'Show keyboard shortcuts'], ['↑ / ↓', 'Move between search results'],
    ['Enter', 'Open a search result'], ['Esc', 'Close the dialog'],
  ].map(([key, text]) => `<dt><kbd>${key}</kbd></dt><dd>${text}</dd>`).join('')}</dl>`, 'autofocus');
  const input = search.querySelector('input');
  const results = search.querySelector('ul');
  const count = search.querySelector('[aria-live]');
  const empty = search.querySelector('.search-empty');

  function filter() {
    const query = input.value.toLowerCase().trim();
    const fuzzy = text => {
      let pos = 0;
      for (const ch of text.toLowerCase()) if (ch === query[pos]) pos++;
      return pos === query.length;
    };
    const matches = items.filter(([title, , name = '']) => fuzzy(title) || fuzzy(name));
    results.replaceChildren(...matches.map(([title, url]) => {
      const li = document.createElement('li');
      const a = li.appendChild(document.createElement('a'));
      a.href = url;
      a.textContent = title;
      return li;
    }));
    count.textContent = matches.length + ' result' + (matches.length === 1 ? '' : 's');
    results.hidden = !matches.length;
    empty.hidden = !!matches.length;
  }
  function openSearch() {
    if (search.open || shortcuts.open) return;
    input.value = '';
    filter();
    search.showModal();
  }
  searchButton.onclick = openSearch;
  input.oninput = filter;
  empty.querySelector('button').onclick = () => {
    input.value = '';
    filter();
    input.focus();
  };
  search.onkeydown = e => {
    const links = [...results.querySelectorAll('a')];
    const i = links.indexOf(e.target);
    if (!links.length || (e.target !== input && i < 0)) return;
    if (e.key === 'Enter' && e.target === input) links[0].click();
    else if (e.key === 'ArrowDown') links[Math.min(i + 1, links.length - 1)].focus();
    else if (e.key === 'ArrowUp') (i < 0 ? links.at(-1) : links[i - 1] || input).focus();
    else return;
    e.preventDefault();
  };
  results.onclick = e => { if (e.target.closest('a')) search.close(); };
  document.onkeydown = e => {
    if (e.defaultPrevented || e.repeat || e.isComposing) return;
    const modified = e.ctrlKey || e.metaKey;
    if (modified && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    } else if (e.key === '?' && !modified && !e.altKey && !search.open && !shortcuts.open &&
      !e.target.closest('input,textarea,select,[contenteditable]')) {
      e.preventDefault();
      shortcuts.showModal();
    }
  };
}
