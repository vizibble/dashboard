import { EnvelopeSimpleIcon, PlusIcon } from '@phosphor-icons/react';
import { roleLabels } from '@vizibble/shared/permissions';
import { useState } from 'react';

import { useInvitationActions } from '@/app/pages/(organisation)/members/hooks/use-invitation-actions';
import { useMemberAccess } from '@/app/pages/(organisation)/members/hooks/use-member-access';
import { useFetchInvitations } from '@/app/pages/(organisation)/members/hooks/use-member-queries';
import { canResendInvitation } from '@/app/pages/(organisation)/members/lib/members';
import type { Invitation } from '@/app/pages/(organisation)/members/types';
import { primaryRole } from '@/app/pages/(organisation)/shared/lib/roles';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { DataTable, type DataTableColumn } from '@/app/shared/components/table/data-table';
import { Badge } from '@/app/shared/components/ui/badge';
import { Button } from '@/app/shared/components/ui/button';
import { formatDate } from '@/app/shared/utils/time/format-date';

type InvitationsSectionProps = {
  onInvite: () => void;
};

/** Pending invitations. Owns its query and resend/cancel workflow. */
export function InvitationsSection({ onInvite }: InvitationsSectionProps) {
  const { canInvite, canCancel, isOwner } = useMemberAccess();

  const canManage = canInvite || canCancel;

  const { data: invitations = [] } = useFetchInvitations(canManage);

  const { resend, cancel, isResending, isCancelling } = useInvitationActions();

  const [revoking, setRevoking] = useState<Invitation | null>(null);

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
            <Button variant="ghost" size="sm" disabled={isResending} onClick={() => void resend(invitation)}>
              Resend
            </Button>
          )}
          {canCancel && (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              disabled={isCancelling}
              onClick={() => setRevoking(invitation)}
            >
              Cancel invitation
            </Button>
          )}
        </div>
      ),
    },
  ];

  if (!canManage) {
    return null;
  }

  return (
    <section aria-labelledby="pending-invitations" className="surface overflow-hidden">
      <header className="flex items-center justify-between gap-2 border-b px-4 py-2.5">
        <h2 id="pending-invitations" className="text-sm font-semibold">
          Pending invitations{' '}
          <span className="text-muted-foreground font-normal tabular-nums">({invitations.length})</span>
        </h2>
      </header>
      {invitations.length === 0 ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <EnvelopeSimpleIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
          <p className="text-muted-foreground min-w-0 flex-1 text-sm">No pending invitations.</p>
          {canInvite && (
            <Button variant="outline" size="sm" onClick={onInvite}>
              <PlusIcon aria-hidden="true" /> Invite member
            </Button>
          )}
        </div>
      ) : (
        <DataTable columns={columns} rows={invitations} getRowId={(invitation) => invitation.id} />
      )}
      <ConfirmDialog
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        onConfirm={() => {
          if (revoking) {
            void cancel(revoking).then(() => setRevoking(null));
          }
        }}
        title="Cancel invitation?"
        description={`${revoking?.email ?? 'This person'} will no longer be able to join with this invitation.`}
        confirmLabel="Cancel invitation"
        cancelLabel="Keep it"
        destructive
        isPending={isCancelling}
      />
    </section>
  );
}
