const harnessRelease = /^([a-z0-9]+(?:-[a-z0-9]+)*)-x86-[0-9a-f]{12}$/;

export function releaseApp(release) {
  const match = harnessRelease.exec(release);
  if (!match) throw new Error('Expected a harness release named <app-id>-x86-<12hex>.ard.');
  return match[1];
}

export function existingRelease(catalog, release) {
  const app = releaseApp(release);
  if (!Array.isArray(catalog?.apps) || !Array.isArray(catalog.brokenApps) || catalog.brokenApps.length) {
    throw new Error('App Lab returned an incomplete catalog or reported broken apps.');
  }
  const seen = new Set();
  let existing;
  for (const entry of catalog.apps) {
    const alias = typeof entry?.id === 'string' && Buffer.from(entry.id, 'base64url').toString('utf8');
    const match = alias && /^(user|release):([^/:\x00-\x1f]+)$/.exec(alias);
    if (!match || Buffer.from(alias).toString('base64url') !== entry.id ||
        entry.release !== (match[1] === 'release') || (entry.release_id && entry.release_id !== match[2])) {
      throw new Error('App Lab returned an ambiguous catalog entry.');
    }
    if (seen.has(alias)) throw new Error(`App Lab catalog conflict: duplicate ${alias}.`);
    seen.add(alias);
    const [, kind, slug] = match;
    const owner = kind === 'user' ? slug : harnessRelease.exec(slug)?.[1];
    if (owner !== app) continue;
    if (kind === 'user' || slug !== release || (entry.release_label && entry.release_label !== release.slice(app.length + 1))) {
      throw new Error(`Cannot install ${release}: catalog conflict with ${alias}. No app was removed.`);
    }
    existing = alias;
  }
  return existing;
}
