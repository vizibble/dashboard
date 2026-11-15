import { EnvelopeSimpleIcon, PlusIcon } from '@phosphor-icons/react';
import { roleLabels } from '@vizibble/shared/permissions';

import type { MemberAccess } from '@/app/pages/(organisation)/members/hooks/use-member-access';
import { canResendInvitation } from '@/app/pages/(organisation)/members/lib/members';
import type { Invitation } from '@/app/pages/(organisation)/members/types';
import { primaryRole } from '@/app/pages/(organisation)/shared/lib/roles';
import { DataTable, type DataTableColumn } from '@/app/shared/components/data-table';
import { Badge } from '@/app/shared/components/ui/badge';
import { Button } from '@/app/shared/components/ui/button';
import { formatDate } from '@/app/shared/utils/format-date';

type InvitationsSectionProps = {
  access: MemberAccess;
  invitations: Invitation[];
  onInvite: () => void;
  onResend: (invitation: Invitation) => void;
  onCancel: (invitation: Invitation) => void;
  isResending: boolean;
  isCancelling: boolean;
};

export function InvitationsSection({
  access,
  invitations,
  onInvite,
  onResend,
  onCancel,
  isResending,
  isCancelling,
}: InvitationsSectionProps) {
  const { canInvite, canCancel, isOwner } = access;

  const columns: DataTableColumn<Invitation>[] = [
    {
      id: 'email',
      header: 'Email',
      cell: (invitation) => <span className="font-medium">{invitation.email}</span>,
    },
    {
      id: 'role',
      header: 'Role',
      className: 'w-32',
      cell: (invitation) => (
        <Badge variant="secondary">{roleLabels[primaryRole(invitation.role ?? 'member')]}</Badge>
      ),
    },
    {
      id: 'expires',
      header: 'Expires',
      className: 'w-32 hidden sm:table-cell',
      cell: (invitation) => <span className="tabular-nums">{formatDate(invitation.expiresAt)}</span>,
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'w-44 text-right',
      cell: (invitation) => (
        <div className="flex justify-end gap-1">
          {canResendInvitation({
            canInvite,
            invitationRole: invitation.role ?? 'member',
            viewerIsOwner: isOwner,
          }) && (
            <Button variant="ghost" size="sm" disabled={isResending} onClick={() => onResend(invitation)}>
              Resend
            </Button>
          )}
          {canCancel && (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              disabled={isCancelling}
              onClick={() => onCancel(invitation)}
            >
              Cancel
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <section aria-labelledby="pending-invitations" className="bg-card overflow-hidden rounded-lg border">
      <header className="flex items-center justify-between gap-2 border-b px-4 py-2.5">
        <h2 id="pending-invitations" className="text-sm font-semibold">
          Pending invitations{' '}
          <span className="text-muted-foreground font-normal tabular-nums">({invitations.length})</span>
        </h2>
      </header>
      {invitations.length === 0 ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <EnvelopeSimpleIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
          <p className="text-muted-foreground min-w-0 flex-1 text-sm">
            No pending invitations. Invitations you send stay here until they are accepted or expire.
          </p>
          {canInvite && (
            <Button variant="outline" size="sm" onClick={onInvite}>
              <PlusIcon aria-hidden="true" /> Invite member
            </Button>
          )}
        </div>
      ) : (
        <DataTable columns={columns} rows={invitations} getRowId={(invitation) => invitation.id} />
      )}
    </section>
  );
}
