#!/usr/bin/env node
// Build-time sync of public ORCID publications and recent public GitHub activity.
// Uses native fetch (Node 20+), no extra dependencies.
// If a source fails or times out, the previous data in src/data/live.json is kept,
// and the build is never failed by this script.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ORCID_ID = "0009-0005-0841-6953";
const ORCID_URL = `https://orcid.org/${ORCID_ID}`;
const GITHUB_USER = "artaasd95";
const EXCLUDED_REPOS = new Set(["artaasd95.github.io", "artaasd95"]);
const TIMEOUT_MS = 15000;
const MAX_ACTIVITY = 5;
const FALLBACK_ACTIVITY = 4;

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = resolve(__dirname, "../src/data/live.json");

async function fetchJson(url, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function readPrevious() {
  try {
    return JSON.parse(await readFile(OUT_PATH, "utf8"));
  } catch {
    return null;
  }
}

function cleanText(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function shorten(text, max = 90) {
  const t = cleanText(text);
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.—-]+$/, "") + "…";
}

// ---------- ORCID ----------
function doiUrl(externalIds) {
  const ids = externalIds?.["external-id"] ?? [];
  const doi = ids.find((id) => String(id?.["external-id-type"] ?? "").toLowerCase() === "doi");
  if (!doi) return null;
  const fromUrl = doi["external-id-url"]?.value;
  if (fromUrl && /^https?:\/\//i.test(fromUrl)) return fromUrl.replace(/^http:\/\//i, "https://");
  const value = cleanText(doi["external-id-normalized"]?.value || doi["external-id-value"]);
  if (!value) return null;
  return `https://doi.org/${value.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")}`;
}

function parseOrcidWorks(data) {
  const groups = Array.isArray(data?.group) ? data.group : [];
  const pubs = [];
  for (const group of groups) {
    const summaries = Array.isArray(group?.["work-summary"]) ? group["work-summary"] : [];
    const work = summaries.find((w) => !w?.visibility || w.visibility === "public") ?? null;
    if (!work) continue;
    const title = cleanText(work?.title?.title?.value);
    if (!title) continue;
    const date = work["publication-date"] ?? null;
    const year = cleanText(date?.year?.value);
    const month = cleanText(date?.month?.value);
    const day = cleanText(date?.day?.value);
    const url =
      doiUrl(work["external-ids"]) ||
      doiUrl(group["external-ids"]) ||
      cleanText(work?.url?.value) ||
      null;
    pubs.push({
      title,
      journal: cleanText(work?.["journal-title"]?.value) || null,
      year: year || null,
      type: cleanText(work?.type) || null,
      url,
      _sort: `${year.padStart(4, "0")}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`,
    });
  }
  pubs.sort((a, b) => b._sort.localeCompare(a._sort) || a.title.localeCompare(b.title));
  // Rule: only show ORCID publications from 2026 onward (year > 2025).
  return pubs.filter(isRecentPublication).map(({ _sort, ...pub }) => pub);
}

const MIN_PUBLICATION_YEAR = 2025;

function isRecentPublication(pub) {
  if (pub?.year === null || pub?.year === undefined || pub.year === "") return false;
  const year = Number.parseInt(String(pub.year), 10);
  return Number.isFinite(year) && year > MIN_PUBLICATION_YEAR;
}

// ---------- GitHub ----------
function githubHeaders() {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": `${GITHUB_USER}-pages-sync`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return headers;
}

function repoNameFromFull(fullName) {
  const parts = String(fullName ?? "").split("/");
  if (parts.length !== 2) return null;
  if (parts[0].toLowerCase() !== GITHUB_USER.toLowerCase()) return null;
  return parts[1];
}

function isEngineeringRepo(name, forkNames) {
  if (!name) return false;
  const lower = name.toLowerCase();
  return !EXCLUDED_REPOS.has(lower) && !forkNames.has(lower);
}

function describeEvent(event, repoName) {
  const p = event.payload ?? {};
  const repoUrl = `https://github.com/${GITHUB_USER}/${repoName}`;
  switch (event.type) {
    case "PushEvent": {
      const commits = Array.isArray(p.commits) ? p.commits : [];
      const count = Number(p.size ?? commits.length) || commits.length;
      const head = commits.length ? cleanText(commits[commits.length - 1]?.message).split("\n")[0] : "";
      const noun = count === 1 ? "commit" : "commits";
      const summary = head
        ? `Pushed ${count || 1} ${count ? noun : "commit"} — ${shorten(head, 80)}`
        : `Pushed ${count || 1} ${count ? noun : "commit"}`;
      const sha = p.head || p.after;
      return { action: "push", summary, url: sha ? `${repoUrl}/commit/${sha}` : repoUrl };
    }
    case "ReleaseEvent": {
      if (p.action && p.action !== "published") return null;
      const rel = p.release ?? {};
      const label = cleanText(rel.name) || cleanText(rel.tag_name);
      return {
        action: "release",
        summary: label ? `Published release ${shorten(label, 70)}` : "Published a release",
        url: rel.html_url || `${repoUrl}/releases`,
      };
    }
    case "CreateEvent": {
      if (p.ref_type === "tag") {
        return {
          action: "tag",
          summary: `Created tag ${cleanText(p.ref)}`,
          url: p.ref ? `${repoUrl}/releases/tag/${encodeURIComponent(p.ref)}` : repoUrl,
        };
      }
      if (p.ref_type === "repository") {
        return { action: "create", summary: "Created repository", url: repoUrl };
      }
      return null;
    }
    case "PullRequestEvent": {
      const pr = p.pull_request ?? {};
      const merged = p.action === "closed" && pr.merged;
      if (!(p.action === "opened" || merged)) return null;
      const title = cleanText(pr.title);
      const verb = merged ? "Merged" : "Opened";
      return {
        action: merged ? "pull-request-merged" : "pull-request-opened",
        summary: title ? `${verb} pull request — ${shorten(title, 80)}` : `${verb} pull request`,
        url: pr.html_url || repoUrl,
      };
    }
    default:
      return null;
  }
}

function buildActivity(events, repos, forkNames) {
  const entries = [];
  const seenRepos = new Set();
  const sorted = [...events].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  for (const event of sorted) {
    if (event.public === false) continue;
    const repoName = repoNameFromFull(event?.repo?.name);
    if (!isEngineeringRepo(repoName, forkNames)) continue;
    const described = describeEvent(event, repoName);
    if (!described) continue;
    const key = repoName.toLowerCase();
    if (seenRepos.has(key)) continue; // one crisp entry per repo
    seenRepos.add(key);
    entries.push({
      repo: repoName,
      repoUrl: `https://github.com/${GITHUB_USER}/${repoName}`,
      action: described.action,
      summary: described.summary,
      date: event.created_at,
      url: described.url,
    });
    if (entries.length >= MAX_ACTIVITY) break;
  }

  if (entries.length >= 3) return { entries, source: "events" };

  // Sparse events: fall back to the most recently pushed public engineering repos.
  const fallback = repos
    .filter((r) => isEngineeringRepo(r.name, forkNames))
    .sort((a, b) => String(b.pushed_at).localeCompare(String(a.pushed_at)))
    .slice(0, FALLBACK_ACTIVITY)
    .map((r) => {
      const desc = shorten(r.description, 90);
      return {
        repo: r.name,
        repoUrl: r.html_url,
        action: "updated",
        summary: desc ? `Updated ${r.name} — ${desc}` : `Updated ${r.name}`,
        date: r.pushed_at,
        url: r.html_url,
      };
    });
  return { entries: fallback.length ? fallback : entries, source: fallback.length ? "recent-repos" : "events" };
}

async function syncGithub() {
  const headers = githubHeaders();
  const repos = await fetchJson(
    `https://api.github.com/users/${GITHUB_USER}/repos?sort=pushed&per_page=100&type=owner`,
    headers,
  );
  if (!Array.isArray(repos)) throw new Error("Unexpected repos response");

  const forkNames = new Set(repos.filter((r) => r.fork).map((r) => String(r.name).toLowerCase()));
  const repoMeta = {};
  for (const r of repos) {
    if (r.fork || r.private) continue;
    repoMeta[String(r.name).toLowerCase()] = {
      stars: Number(r.stargazers_count ?? 0),
      language: r.language ?? null,
      pushedAt: r.pushed_at ?? null,
      url: r.html_url,
      description: r.description ?? null,
    };
  }

  let events = [];
  let eventsOk = true;
  try {
    const data = await fetchJson(
      `https://api.github.com/users/${GITHUB_USER}/events/public?per_page=100`,
      headers,
    );
    if (!Array.isArray(data)) throw new Error("Unexpected events response");
    events = data;
  } catch (err) {
    eventsOk = false;
    console.warn(`[sync] GitHub events unavailable (${err.message}); using recently pushed repos.`);
  }

  const { entries, source } = buildActivity(events, repos, forkNames);

  // Project cards may link to a renamed repo (GitHub redirects old names).
  // Resolve those old names to the current repo so the card still gets its metadata.
  const repoAliases = {};
  try {
    const resume = JSON.parse(await readFile(resolve(__dirname, "../src/data/resume.json"), "utf8"));
    for (const proj of resume.projects ?? []) {
      const m = String(proj?.url ?? "").match(/github\.com\/artaasd95\/([^/#?]+)/i);
      if (!m) continue;
      const linked = decodeURIComponent(m[1]).replace(/\.git$/i, "");
      if (repoMeta[linked.toLowerCase()]) continue;
      try {
        const res = await fetch(`https://github.com/${GITHUB_USER}/${linked}`, {
          method: "HEAD",
          redirect: "follow",
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        const target = new URL(res.url).pathname.split("/").filter(Boolean);
        if (res.ok && target.length === 2 && target[0].toLowerCase() === GITHUB_USER.toLowerCase()) {
          const canonical = target[1].toLowerCase();
          if (canonical !== linked.toLowerCase() && repoMeta[canonical]) {
            repoAliases[linked.toLowerCase()] = canonical;
            console.log(`[sync] Resolved renamed repo ${linked} -> ${target[1]}.`);
          }
        }
      } catch (err) {
        console.warn(`[sync] Could not resolve ${linked} (${err.message}).`);
      }
    }
  } catch (err) {
    console.warn(`[sync] Could not read resume.json for alias resolution (${err.message}).`);
  }

  return { repoMeta, repoAliases, recentActivity: entries, activitySource: source, eventsOk };
}

// ---------- Main ----------
async function main() {
  const previous = await readPrevious();

  const [orcidResult, githubResult] = await Promise.allSettled([
    fetchJson(`https://pub.orcid.org/v3.0/${ORCID_ID}/works`, { Accept: "application/json" }).then(parseOrcidWorks),
    syncGithub(),
  ]);

  const next = {
    syncedAt: new Date().toISOString(),
    orcidId: ORCID_ID,
    orcidUrl: ORCID_URL,
    // Also drop any pre-2026 entries cached from an earlier sync.
    publications: (previous?.publications ?? []).filter(isRecentPublication),
    recentActivity: previous?.recentActivity ?? [],
    activitySource: previous?.activitySource ?? null,
    repoMeta: previous?.repoMeta ?? {},
    repoAliases: previous?.repoAliases ?? {},
  };

  if (orcidResult.status === "fulfilled") {
    next.publications = orcidResult.value;
    console.log(`[sync] ORCID: ${next.publications.length} public work(s) after 2025.`);
  } else {
    console.warn(`[sync] ORCID unavailable (${orcidResult.reason?.message}); keeping previous publications.`);
  }

  if (githubResult.status === "fulfilled") {
    next.repoMeta = githubResult.value.repoMeta;
    next.repoAliases = githubResult.value.repoAliases;
    next.recentActivity = githubResult.value.recentActivity;
    next.activitySource = githubResult.value.activitySource;
    console.log(
      `[sync] GitHub: ${Object.keys(next.repoMeta).length} public repo(s) in metadata, ` +
        `${next.recentActivity.length} activity entr(ies) from ${next.activitySource}.`,
    );
  } else {
    console.warn(`[sync] GitHub unavailable (${githubResult.reason?.message}); keeping previous repo data.`);
  }

  if (orcidResult.status !== "fulfilled" && githubResult.status !== "fulfilled" && previous) {
    next.syncedAt = previous.syncedAt ?? next.syncedAt;
  }

  await mkdir(dirname(OUT_PATH), { recursive: true });
  await writeFile(OUT_PATH, JSON.stringify(next, null, 2) + "\n", "utf8");
  console.log("[sync] Wrote src/data/live.json");
}

main().catch((err) => {
  // Never fail the site build because of the sync step.
  console.warn(`[sync] Unexpected error (${err?.message}); leaving existing live data untouched.`);
  process.exit(0);
});
