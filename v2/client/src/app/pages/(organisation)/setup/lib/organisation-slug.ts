const SLUG_MAX_LENGTH = 48;

/** A URL slug from a name: accents removed, lowercase, words joined by hyphens. */
function generateOrganisationSlug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, '');
}

/** A slug candidate for a name. Retries append a short random suffix. Names with no latin letters fall back to "org". */
export function slugCandidate(name: string, attempt: number): string {
  const base = generateOrganisationSlug(name);

  const root = base.length >= 2 ? base : 'org';

  if (attempt === 0) {
    return root;
  }
  const suffix = Math.random().toString(36).slice(2, 6);

  return `${root.slice(0, SLUG_MAX_LENGTH - 5).replace(/-+$/g, '')}-${suffix}`;
}
