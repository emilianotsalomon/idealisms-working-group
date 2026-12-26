/* Members' mode of the public reader. With the GitHub token annot.js keeps in this browser, the site also shows what is
   private, fetched from the private repository's members-site branch (tools/publish.py builds it):
     index      the private texts join the one library list, marked "members"; a bar under the shelf says so
     graph      the 3D map of the whole library (graph.json from the members' build)
     404 page   a private text, opened at its usual address
     text page  the members' version of a public text when it carries the group's notes
     resources  the Machine Study Resources tab (members only)
   Visitors without a token see the public texts only; every page's footer tells them members' mode exists. */
(function () {
  const CFG = window.MEMBERS || {};
  if (!CFG.repo) return;
  const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
                  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const token = () => store.get('annot-token') || '';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const url = path => `https://api.github.com/repos/${CFG.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${CFG.branch}`;
  const auth = accept => ({ headers: { Authorization: 'Bearer ' + token(), Accept: accept } });
  // the contents API sniffs some binary search shards (ix/*.bin) as UTF-16 and transcodes them, raw and base64 alike (#76);
  // the git blobs API keeps the bytes, so a .bin is fetched by its sha from one listing of its folder
  // shortcut: a contents listing stops at 1,000 files; past that many shards, list ix/ through the git trees API
  const shas = {};
  const shaIn = dir => shas[dir] || (shas[dir] = fetch(url(dir), auth('application/vnd.github+json'))
    .then(r => r.ok ? r.json() : []).then(l => Object.fromEntries(l.map(f => [f.name, f.sha]))));
  const get = path => {
    if (!/\.bin$/.test(path)) return fetch(url(path), auth('application/vnd.github.raw'));
    const i = path.lastIndexOf('/');
    return shaIn(path.slice(0, i)).then(s => s[path.slice(i + 1)]
      ? fetch(`https://api.github.com/repos/${CFG.repo}/git/blobs/${s[path.slice(i + 1)]}`, auth('application/vnd.github.raw'))
      : new Response(null, { status: 404 }));
  };
  const replacePage = html => { document.open(); document.write(html); document.close(); };
  if (token()) window.membersGet = get;             // the index's search and the map read the members' terms.json through this (public copy if refused)
  function shelf() {                                  // members.json, once per browser tab
    let s = null; try { s = sessionStorage.getItem('members-shelf'); } catch (e) {}
    if (s) return Promise.resolve(JSON.parse(s));
    return get('members.json').then(r => r.ok ? r.json() : null).then(j => { if (j) try { sessionStorage.setItem('members-shelf', JSON.stringify(j)); } catch (e) {} return j; });
  }
  function signOut() {
    if (!confirm('Leave members’ mode in this browser? The private texts will be hidden again.')) return;
    store.set('annot-token', ''); try { sessionStorage.removeItem('members-shelf'); } catch (e) {} location.reload();
  }
  function signIn() {                                 // a small dialog that says what members' mode is and how to get in
    const from = document.activeElement, bg = document.createElement('div');
    bg.className = 'an-dlg';
    bg.innerHTML = `<form class="an-box" role="dialog" aria-modal="true" aria-labelledby="si-h">
      <h3 id="si-h">Member sign-in</h3>
      <p>Members of the Idealisms Working Group can read the texts that are not public, and the group’s notes,
      here in the same library. Sign in with a GitHub token that can read the group’s private repository <i>${esc(CFG.repo)}</i>.</p>
      <ol><li><a class="in" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Make a fine-grained token</a>:
            resource owner ${esc(CFG.repo.split('/')[0])}, repository ${esc(CFG.repo.split('/')[1])}, permission “Contents: read and write”.</li>
        <li>Paste it below. It stays in this browser only.</li></ol>
      <label>Token<input name="t" type="password" autocomplete="off" placeholder="github_pat_…" aria-describedby="si-e"></label><p class="err" id="si-e" role="alert"></p>
      <div class="an-row"><button class="btn pri">Sign in</button><button type="button" class="btn" data-x>Cancel</button></div></form>`;
    document.body.appendChild(bg);
    const f = bg.querySelector('form'); f.t.focus();
    const close = () => { bg.remove(); if (from && from.focus) from.focus(); };
    bg.querySelector('[data-x]').onclick = close; bg.onclick = e => { if (e.target === bg) close(); };
    bg.onkeydown = e => { if (e.key === 'Escape') close(); };
    f.onsubmit = e => { e.preventDefault(); const t = f.t.value.trim();
      if (!t) { f.t.setAttribute('aria-invalid', 'true'); f.querySelector('.err').textContent = 'Paste your GitHub token here first.'; f.t.focus(); return; }
      store.set('annot-token', t); try { sessionStorage.removeItem('members-shelf'); } catch (e) {} location.reload(); };
  }
  // the top bar's "Sign in" and the footer's link (shell.py): the dialog, or signing out; #sign-in is the same from another page
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('[data-account]');
    if (a) { e.preventDefault(); token() ? signOut() : signIn(); } });
  if (location.hash === '#sign-in') { history.replaceState(null, '', location.pathname + location.search); token() ? signOut() : signIn(); }
  function refused() {                                // the saved token no longer reads the private repository
    document.querySelectorAll('[data-account]').forEach(a => { (a.querySelector('span') || a).textContent = 'Sign in again'; a.removeAttribute('data-account'); a.removeAttribute('aria-label');
      a.onclick = e => { e.preventDefault(); signIn(); }; });
  }

  if (CFG.page) {                                     // 404.html: a page the public site does not have
    const m = document.getElementById('m');
    let rel = decodeURIComponent(location.pathname);
    rel = rel.startsWith(CFG.base) ? rel.slice(CFG.base.length) : '';
    const home = `<p><a href="${CFG.base}">The library</a></p>`;
    if (!/\.html$/.test(rel)) { m.innerHTML = '<h1>Not found</h1><p>There is no page at this address.</p>' + home; return; }
    if (!token()) { m.innerHTML = '<h1>Members only</h1><p>This text is not public. Members of the group can read it in members’ mode.</p>'
                                + '<p><button id="si" class="btn pri">Sign in</button></p>' + home; document.getElementById('si').onclick = signIn; return; }
    get(rel).then(r => r.ok ? r.text() : Promise.reject(r.status)).then(replacePage)
      .catch(() => { m.innerHTML = '<h1>Not found</h1><p>Either there is no such text, or the token saved in this browser cannot read the group’s private repository '
                                 + `(<i>${esc(CFG.repo)}</i>). A token made for the old public repository does not work: make a new one and sign in again.</p>`
                                 + '<p><button id="si" class="btn pri">Sign in again</button></p>' + home;
                     document.getElementById('si').onclick = signIn; });
    return;
  }

  const rel = (window.ANNOT || {}).rel;
  if (rel) {                                          // a public text page: swap in the members' version if it has notes
    if (token()) shelf().then(j => { if (j && j.notes.includes(rel)) get(rel + '.html').then(r => r.ok ? r.text() : null).then(h => { if (h) replacePage(h); }); });
    return;
  }

  if (window.drawGraph) {                             // the map: the members' graph holds the private texts too
    if (!token()) return;
    window.graphFromMembers = true;
    get('graph.json').then(r => r.ok ? r.json() : Promise.reject(r.status)).then(d => window.drawGraph(d))
      .catch(() => { window.graphFromMembers = false; fetch('graph.json').then(r => r.json()).then(d => window.drawGraph(d));
                     refused(); });
    return;
  }

  const lib = document.getElementById('v-lib');       // the index
  if (!lib || !window.libAdd) return;
  const bar = document.getElementById('members-bar'), resList = document.getElementById('reslist');
  if (!token()) return;                               // the footer of every page tells visitors that members' mode exists
  const LANG = { de: 'German', es: 'Spanish', fr: 'French', it: 'Italian', la: 'Latin', hu: 'Hungarian', en: 'English', el: 'Greek', pt: 'Portuguese', grc: 'Ancient Greek' };
  function row(t) {                                   // the same markup reader.py gives a public text's row
    const mono = t.translation_language === 'none', ym = /\d{4}/.exec(t.year || ''), yr = ym ? +ym[0] : 0;
    const surname = t.author ? t.author.split(/\s+/).pop() : '~';
    const d = document.createElement('div'); d.className = 'row members';
    Object.assign(d.dataset, { author: t.author || '—', sort: `${surname} ${t.author}`, genre: t.genre || 'Other', lang: LANG[t.original_language] || t.original_language || '—',
                               century: yr ? `${Math.floor((yr - 1) / 100) + 1}th century` : 'undated', year: yr, order: t.order || '', tr: mono ? '0' : '1', words: t.words || '',
                               section: t.section || '', kind: t.kind || '', coll: t.collection || '', ys: t.year || '' });   // section: once publish.py's ROW carries it (#123)
    if (t.cite) Object.assign(d.dataset, { cite: t.cite, src: t.src });   // the MLA citation, already HTML (#478)
    if (t.added) d.dataset.added = t.added;           // the 'Recently added' tab reads these (#206)
    if (t.added_en) d.dataset.addedEn = t.added_en;
    d.innerHTML = `<div class="t"><a href="${esc(t.rel)}.html">${esc(t.author)}, <i>${esc(t.title)}</i></a>` + (t.year ? ` (${esc(t.year)})` : '')
      + (t.collection ? `, ${esc(t.collection)}` : '') + (t.title_en ? `<span class="en">${esc(t.title_en)}</span>` : '') + '</div>'
      + `<div class="m">${t.pages && t.pages !== '0' ? esc(t.pages) + ' pp.' : ''}${t.original_language ? `<span class="chip">${esc(LANG[t.original_language] || t.original_language)}${mono ? '' : ' and English'}</span>` : ''}`
      + `<span class="chip mem">members</span></div>`;
    return d;
  }
  shelf().then(j => {
    if (!j) { refused();
              if (bar) { bar.className = 'mbar'; bar.innerHTML = `<span>The token saved in this browser cannot read <i>${esc(CFG.repo)}</i>, so only the public texts are shown.</span><button class="btn">Sign in again</button>`;
                         bar.querySelector('button').onclick = signIn; }
              return; }
    const listed = new Set([...document.querySelectorAll('.row .t a')].map(a => a.getAttribute('href')));
    j.private = j.private.filter(t => !listed.has(t.rel + '.html'));   // the saved list can predate a text's being made public (#400)
    window.libAdd(j.private.map(row));
    if (resList && (j.resources || []).length)        // the study resources: members only
      resList.innerHTML = j.resources.map(r => `<div class="row"><div class="t"><a href="${esc(r.rel)}.html">${esc(r.title)}</a>`
        + ((r.about || r.author) ? `<span class="en">${esc([r.about, r.author].filter(Boolean).join(', '))}</span>` : '') + '</div>'
        + `<div class="m">${r.kind ? `<span class="chip">${esc(r.kind)}</span>` : ''}</div></div>`).join('');
    if (!bar) return;
    bar.className = 'mbar';
    bar.innerHTML = `<span>You are signed in. The library includes ${j.private.length} members-only texts, marked <span class="mem">members</span>, and public texts show the group’s notes.</span>
      <button class="btn">Members’ texts only</button>`;
    const only = bar.querySelector('button');
    only.onclick = () => { const on = only.dataset.on !== '1'; only.dataset.on = on ? '1' : ''; only.textContent = on ? 'Show all texts' : 'Members’ texts only'; window.libOnly(on ? '.row.members' : null); };
  });
})();
