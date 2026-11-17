/** Public page a share token opens. */
export function shareUrl(token: string) {
  return `${window.location.origin}/share/${token}`;
}

/** Days from now as an ISO instant, or null for a link that never expires. */
export function expiryFrom(days: number | null) {
  return days === null ? null : new Date(Date.now() + days * 86_400_000).toISOString();
}
