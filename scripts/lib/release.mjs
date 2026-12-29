// What a release decides, apart from the store and the disk: versions, their order and what stops it.

/** -1, 0 or 1. Chrome versions are up to four numbers; a missing one counts as zero. */
export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 4; i++) {
    const gap = (x[i] ?? 0) - (y[i] ?? 0);
    if (gap !== 0) return Math.sign(gap);
  }
  return 0;
}

const revision = (raw) => (raw ? { state: raw.state ?? 'UNKNOWN', version: raw.distributionChannels?.[0]?.crxVersion ?? null } : null);
/** The published version and the one sent, from the store's answer. */
export const storeStatus = (answer) => ({ published: revision(answer?.publishedItemRevisionStatus), submitted: revision(answer?.submittedItemRevisionStatus) });

/** Why this version cannot be sent; '' when it can. */
export function blocker(local, { published, submitted }) {
  if (submitted?.state === 'PENDING_REVIEW') return `version ${submitted.version ?? '?'} is still in review`;
  if (published?.version && compareVersions(local, published.version) <= 0) return `version ${published.version} is already published: raise the number first`;
  return '';
}

/** Why the code on disk is not the public one; '' when it is. What the store gets must be what the repository shows. */
export function sourceBlocker({ dirty, head, main }) {
  if (dirty) return 'there are changes without a commit';
  return head === main ? '' : 'this is not the latest main';
}
