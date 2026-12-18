// Reads public GitHub data for the profile owner and saves it to profile/data/github.json.
// With no GITHUB_TOKEN it prints a message and exits without an error (cards then use labelled sample data).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'profile/config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('No GITHUB_TOKEN found. Skipping the fetch. Cards will use sample data, clearly labelled.');
  process.exit(0);
}

const query = `
query($login: String!) {
  user(login: $login) {
    login
    followers { totalCount }
    repositories(ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false, first: 100) {
      totalCount
      nodes {
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name } }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
  }
}`;

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

try {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables: { login: cfg.username } }),
  });
  if (!res.ok) throw new Error(`GitHub API answered ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(json.errors.map((e) => e.message).join('; '));
  const u = json.data.user;
  if (!u) throw new Error(`User ${cfg.username} not found`);

  const langTotals = new Map();
  let stars = 0;
  for (const repo of u.repositories.nodes) {
    stars += repo.stargazerCount;
    for (const e of repo.languages.edges) langTotals.set(e.node.name, (langTotals.get(e.node.name) || 0) + e.size);
  }
  const languages = [...langTotals.entries()].map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size);

  const cc = u.contributionsCollection;
  const days = cc.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .map((d) => ({ date: d.date, count: d.contributionCount, level: LEVELS[d.contributionLevel] ?? 0 }));

  const out = {
    fetchedAt: new Date().toISOString(),
    login: u.login,
    followers: u.followers.totalCount,
    repos: u.repositories.totalCount,
    stars,
    commits: cc.totalCommitContributions,
    prs: cc.totalPullRequestContributions,
    issues: cc.totalIssueContributions,
    languages,
    calendar: { total: cc.contributionCalendar.totalContributions, days },
  };
  fs.mkdirSync(path.join(ROOT, 'profile/data'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'profile/data/github.json'), JSON.stringify(out));
  console.log(`Saved GitHub data: ${out.commits} commits, ${out.prs} PRs, ${out.issues} issues, ${days.length} calendar days.`);
} catch (err) {
  console.error('Fetch failed:', err.message);
  process.exit(1);
}
