import type { getInvitations, getMembers } from '@/app/pages/(organisation)/members/api';

/** A member of the organisation, as returned by Better Auth. */
export type Member = Awaited<ReturnType<typeof getMembers>>['members'][number];
/** An invitation to join the organisation, as returned by Better Auth. */
export type Invitation = Awaited<ReturnType<typeof getInvitations>>[number];
