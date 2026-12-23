import { DotsThreeIcon, TrashIcon } from '@phosphor-icons/react';
import { roleLabels } from '@vizibble/shared/permissions';

import {
  RemoveMemberDialog,
  RoleChangeDialog,
} from '@/app/pages/(organisation)/members/components/member-dialogs';
import { RolePermissions } from '@/app/pages/(organisation)/members/components/role-permissions';
import { RoleSelect } from '@/app/pages/(organisation)/members/components/role-select';
import { useMemberAccess } from '@/app/pages/(organisation)/members/hooks/use-member-access';
import { useMemberRowActions } from '@/app/pages/(organisation)/members/hooks/use-member-row-actions';
import { canEditMemberRole, removeBlockedReason } from '@/app/pages/(organisation)/members/lib/members';
import type { Member } from '@/app/pages/(organisation)/members/types';
import { primaryRole } from '@/app/pages/(organisation)/shared/lib/roles';
import { ListMessage, ListNoMatch } from '@/app/shared/components/layout/list-view';
import { ErrorState } from '@/app/shared/components/states/error-state';
import { TableSkeleton } from '@/app/shared/components/states/table-skeleton';
import { DataTable, type DataTableColumn } from '@/app/shared/components/table/data-table';
import { Avatar, AvatarFallback, AvatarImage } from '@/app/shared/components/ui/avatar';
import { Badge } from '@/app/shared/components/ui/badge';
import { Button } from '@/app/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/app/shared/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/shared/components/ui/tooltip';
import { formatDate } from '@/app/shared/utils/time/format-date';

const memberSkeletonColumns = [
  { id: 'member', header: 'Member', className: 'sm:w-80', skeletonClassName: 'w-40' },
  { id: 'role', header: 'Role', className: 'sm:w-52', skeletonClassName: 'w-24' },
  {
    id: 'joined',
    header: 'Joined',
    className: 'w-32 hidden sm:table-cell',
    skeletonClassName: 'w-20',
  },
  {
    id: 'actions',
    header: <span className="sr-only">Actions</span>,
    className: 'text-right',
    skeletonClassName: 'w-8 ml-auto',
  },
];

type MembersTableProps = {
  members: Member[];
  ownerCount: number;
  search: string;
  onClearSearch: () => void;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
};

/** The members list with its loading, error and no-match states. */
export function MembersTable({
  members,
  ownerCount,
  search,
  onClearSearch,
  isLoading,
  isError,
  isFetching,
  onRetry,
}: MembersTableProps) {
  const { myUserId, isOwner, canChangeRoles, canRemove, grantableRoles } = useMemberAccess();

  const {
    roleChange,
    requestRoleChange,
    closeRoleChange,
    confirmRoleChange,
    isChangingRole,
    removing,
    requestRemove,
    closeRemove,
    confirmRemove,
    isRemoving,
  } = useMemberRowActions();

  if (isLoading) {
    return <TableSkeleton columns={memberSkeletonColumns} rowCount={4} />;
  }

  if (isError) {
    return (
      <ListMessage>
        <ErrorState
          title="Could not load members"
          message="Couldn't load your organisation's members. Try again."
          onRetry={onRetry}
          isRetrying={isFetching}
        />
      </ListMessage>
    );
  }

  if (members.length === 0) {
    return <ListNoMatch query={search} onClear={onClearSearch} />;
  }

  const columns: DataTableColumn<Member>[] = [
    {
      id: 'name',
      header: 'Member',
      className: 'sm:w-80',
      cell: (member) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar>
            <AvatarImage src={member.user.image ?? undefined} alt="profile-picture" />
            <AvatarFallback className="text-xs font-medium">{initials(member.user.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate font-medium">
              {member.user.name}
              {member.userId === myUserId && (
                <span className="text-muted-foreground font-normal"> (you)</span>
              )}
            </p>
            <p className="text-muted-foreground truncate text-xs">{member.user.email}</p>
          </div>
        </div>
      ),
    },
    {
      id: 'role',
      header: 'Role',
      className: 'sm:w-52',
      cell: (member) => {
        const current = primaryRole(member.role);

        const editable = canEditMemberRole({
          canChangeRoles,
          isSelf: member.userId === myUserId,
          targetRole: member.role,
          viewerIsOwner: isOwner,
        });

        return (
          <div className="flex items-center gap-1">
            {editable ? (
              <RoleSelect
                aria-label={`Role for ${member.user.name}`}
                value={current}
                roles={grantableRoles}
                className="w-28 sm:w-36"
                onChange={(role) => role !== current && requestRoleChange({ member, role })}
              />
            ) : (
              <Badge variant="secondary">{roleLabels[current]}</Badge>
            )}
            <RolePermissions role={member.role} name={member.user.name} />
          </div>
        );
      },
    },
    {
      id: 'joined',
      header: 'Joined',
      className: 'w-32 hidden sm:table-cell',
      cell: (member) => <span className="tabular-nums">{formatDate(member.createdAt)}</span>,
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'text-right',
      cell: (member) => (
        <MemberActions
          member={member}
          blockedReason={removeBlockedReason({
            canRemove,
            isSelf: member.userId === myUserId,
            targetRole: member.role,
            viewerIsOwner: isOwner,
            ownerCount,
          })}
          onRemove={requestRemove}
        />
      ),
    },
  ];

  return (
    <>
      <DataTable columns={columns} rows={members} getRowId={(member) => member.id} />

      <RoleChangeDialog
        roleChange={roleChange}
        onClose={closeRoleChange}
        onConfirm={() => void confirmRoleChange()}
        isPending={isChangingRole}
      />

      <RemoveMemberDialog
        member={removing}
        onClose={closeRemove}
        onConfirm={() => void confirmRemove()}
        isPending={isRemoving}
      />
    </>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  const first = parts.at(0)?.[0] ?? '?';

  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '';

  return `${first}${last}`.toUpperCase();
}

type MemberActionsProps = {
  member: Member;
  blockedReason: string | null;
  onRemove: (member: Member) => void;
};

function MemberActions({ member, blockedReason, onRemove }: MemberActionsProps) {
  const label = `Actions for ${member.user.name}`;

  if (blockedReason) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {/* aria-disabled keeps it focusable so the tooltip explains why. */}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-disabled="true"
            aria-label={`${label}: ${blockedReason}`}
            className="cursor-not-allowed opacity-50 hover:bg-transparent"
          >
            <DotsThreeIcon weight="bold" aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="left">{blockedReason}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label}>
          <DotsThreeIcon weight="bold" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem variant="destructive" onSelect={() => onRemove(member)}>
          <TrashIcon aria-hidden="true" />
          Remove member
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
