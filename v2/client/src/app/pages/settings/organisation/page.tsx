import { PlusIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';

import { InvitationsSection } from '@/app/pages/settings/organisation/components/invitations-section';
import { InviteMemberDialog } from '@/app/pages/settings/organisation/components/invite-member-dialog';
import { MembersTable } from '@/app/pages/settings/organisation/components/members-table';
import { OrganisationSection } from '@/app/pages/settings/organisation/components/organisation-section';
import { useMemberAccess } from '@/app/pages/settings/organisation/hooks/use-member-access';
import { useFetchMembers } from '@/app/pages/settings/organisation/hooks/use-member-queries';
import { countOwners, filterMembers } from '@/app/pages/settings/organisation/lib/members';
import { ListView } from '@/app/shared/components/layout/list-view';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';

/** Everything the whole team shares: name, logo, members and invitations. */
export function OrganisationPage() {
  const { canInvite, grantableRoles } = useMemberAccess();

  const { data: members = [], isLoading, isFetching, isError, refetch } = useFetchMembers();

  const [inviting, setInviting] = useState(false);

  const [search, setSearch] = useState('');

  const visibleMembers = useMemo(() => filterMembers(members, search), [members, search]);

  return (
    <>
      <PageHeader
        title="Organisation"
        actions={
          canInvite && (
            <Button size="sm" onClick={() => setInviting(true)}>
              <PlusIcon /> Invite member
            </Button>
          )
        }
      />

      <OrganisationSection />

      <section aria-labelledby="members" className="space-y-6">
        <h2 id="members" className="sr-only">
          Members
        </h2>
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
      </section>

      <InviteMemberDialog open={inviting} onClose={() => setInviting(false)} roles={grantableRoles} />
    </>
  );
}
