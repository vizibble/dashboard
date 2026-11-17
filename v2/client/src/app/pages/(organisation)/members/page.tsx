import { PlusIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';

import { InvitationsSection } from '@/app/pages/(organisation)/members/components/invitations-section';
import { InviteMemberDialog } from '@/app/pages/(organisation)/members/components/invite-member-dialog';
import { MembersTable } from '@/app/pages/(organisation)/members/components/members-table';
import { useMemberAccess } from '@/app/pages/(organisation)/members/hooks/use-member-access';
import { useFetchMembers } from '@/app/pages/(organisation)/members/hooks/use-member-queries';
import { countOwners, filterMembers } from '@/app/pages/(organisation)/members/lib/members';
import { ListView } from '@/app/shared/components/layout/list-view';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';

export function MembersPage() {
  const { canInvite, grantableRoles } = useMemberAccess();

  const { data: members = [], isLoading, isFetching, isError, refetch } = useFetchMembers();

  const [inviting, setInviting] = useState(false);

  const [search, setSearch] = useState('');

  const visibleMembers = useMemo(() => filterMembers(members, search), [members, search]);

  return (
    <PageContainer>
      <PageHeader
        title="Members"
        description="People in your organisation and what they can access."
        actions={
          canInvite && (
            <Button size="sm" onClick={() => setInviting(true)}>
              <PlusIcon /> Invite member
            </Button>
          )
        }
      />

      <div className="space-y-6">
        <ListView
          search={{ value: search, onChange: setSearch, placeholder: 'Search users…' }}
          count={{ shown: visibleMembers.length, total: members.length }}
          isRefetching={!isLoading && isFetching}
        >
          <MembersTable
            members={visibleMembers}
            ownerCount={countOwners(members)}
            search={search}
            onClearSearch={() => setSearch('')}
            isLoading={isLoading}
            isError={isError}
            isFetching={isFetching}
            onRetry={() => void refetch()}
          />
        </ListView>

        <InvitationsSection onInvite={() => setInviting(true)} />
      </div>

      <InviteMemberDialog open={inviting} onClose={() => setInviting(false)} roles={grantableRoles} />
    </PageContainer>
  );
}
