// the repository's forks for the site's FORKS view, written when the site is published, so a visitor's browser asks
// GitHub nothing: who forked it and when, when each was last pushed to, how far each is behind us and how far ahead
// with work of its own (those commits' first lines), and its pull requests to us. names only, never an address.
//   node .github/forks.mjs owner/name > public/forks.json
// GITHUB_TOKEN, the workflow's own, gives 1,000 requests an hour; without one GitHub allows 60, enough for ~50 forks.
// a fork that cannot be compared (gone, or empty) keeps what the list says of it and "compared": false
const repo = process.argv[2] || process.env.GITHUB_REPOSITORY;
if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
  console.error('forks.mjs owner/name');
  process.exit(1);
}
const token = process.env.GITHUB_TOKEN || '';
let asked = 0;

async function api(path) {
  asked++;
  const r = await fetch(`https://api.github.com${path}`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'owlos-forks', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (!r.ok) {
    const e = new Error(`${path}: HTTP ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return r.json();
}

async function all(path) {                             // every page of a list, 100 a page
  let out = [];
  for (let p = 1; p <= 30; p++) {
    const page = await api(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${p}`);
    out = out.concat(page);
    if (page.length < 100) {
      break;
    }
  }
  return out;
}

const words = (s) => String(s || '').split('\n')[0].replace(/\S+@\S+\.\S+/g, '').trim().slice(0, 140);   // a first line, no address in it
const unix = (d) => (d ? Math.floor(Date.parse(d) / 1000) : 0);

const main = await api(`/repos/${repo}`);
const base = main.default_branch;
const forks = await all(`/repos/${repo}/forks?sort=oldest`);
const pulls = await all(`/repos/${repo}/pulls?state=all`);
const out = [];
for (const f of forks) {
  const e = {
    owner: f.owner.login, name: f.name, created: unix(f.created_at), pushed: unix(f.pushed_at), stars: f.stargazers_count || 0,
    branch: f.default_branch, compared: false, ahead: 0, behind: 0, commits: [], prs: [],
  };
  // its branch against ours: owner:repo:branch names the fork itself, owner:branch is the older form GitHub still takes
  for (const head of [`${f.owner.login}:${f.name}:${f.default_branch}`, `${f.owner.login}:${f.default_branch}`]) {
    try {
      const c = await api(`/repos/${repo}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`);
      e.compared = true;
      e.ahead = c.ahead_by || 0;
      e.behind = c.behind_by || 0;
      e.commits = (c.commits || []).slice(-24).map((k) => ({ t: unix(k.commit && k.commit.author && k.commit.author.date), s: words(k.commit && k.commit.message) }));
      break;
    } catch (err) {
      if (err.status !== 404 && err.status !== 422) {
        throw err;                                     // a limit or GitHub down: no forks.json this time, the site still goes out
      }
    }
  }
  e.prs = pulls.filter((p) => p.head && p.head.repo && p.head.repo.full_name === f.full_name)
    .map((p) => ({ n: p.number, state: p.merged_at ? 'merged' : p.state, title: words(p.title), t: unix(p.created_at) }));
  out.push(e);
}
process.stdout.write(JSON.stringify({ repo, base, at: Math.floor(Date.now() / 1000), stars: main.stargazers_count || 0, forks: out }) + '\n');
console.error(`${out.length} forks, ${out.filter((x) => x.ahead > 0).length} with work of their own, ${asked} requests`);
