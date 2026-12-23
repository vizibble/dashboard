import { PlusIcon } from '@phosphor-icons/react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { TemplatesTable } from '@/app/pages/templates/list/components/templates-table';
import { TemplateDialogs } from '@/app/pages/templates/shared/components/template-dialogs';
import { useTemplateActions } from '@/app/pages/templates/shared/hooks/use-template-actions';
import { useFetchTemplates } from '@/app/pages/templates/shared/hooks/use-template-queries';
import type { TemplateSummary } from '@/app/pages/templates/shared/types';
import { ListStates } from '@/app/shared/components/layout/list-states';
import { ListView } from '@/app/shared/components/layout/list-view';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { TableSkeleton } from '@/app/shared/components/states/table-skeleton';
import { Button } from '@/app/shared/components/ui/button';
import { useTextFilter } from '@/app/shared/hooks/use-text-filter';

const getSearchText = (template: TemplateSummary) => [template.name, template.description];

/** Same columns as TemplatesTable, so nothing moves when the templates arrive. */
const SKELETON_COLUMNS = [
  { id: 'name', header: 'Template', skeletonClassName: 'w-36' },
  {
    id: 'devices',
    header: 'Devices',
    className: 'w-24 text-right',
    skeletonClassName: 'w-6 ml-auto',
  },
  {
    id: 'parameters',
    header: 'Fields',
    className: 'w-28 text-right max-sm:hidden',
    skeletonClassName: 'w-6 ml-auto',
  },
  {
    id: 'actions',
    header: <span className="sr-only">Actions</span>,
    className: 'w-14 text-right',
    skeletonClassName: 'w-6 ml-auto',
  },
];

export function TemplatesListPage() {
  const { organisation } = useOrganisationContext();

  const { openCreate, can } = useTemplateActions();

  const {
    data: templates = [],
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useFetchTemplates(organisation.id);

  const {
    query: search,
    setQuery: setSearch,
    filtered: visibleTemplates,
  } = useTextFilter(templates, getSearchText);

  return (
    <PageContainer>
      <PageHeader
        title="Templates"
        description="One template for each type of device."
        actions={
          can.create && (
            <Button size="sm" onClick={openCreate}>
              <PlusIcon /> Create template
            </Button>
          )
        }
      />
      <ListView
        search={{
          value: search,
          onChange: setSearch,
          placeholder: 'Search templates…',
        }}
        count={{ shown: visibleTemplates.length, total: templates.length }}
        isRefetching={!isLoading && isFetching}
      >
        <ListStates
          noun="templates"
          isLoading={isLoading}
          isError={isError}
          isFetching={isFetching}
          onRetry={() => void refetch()}
          skeleton={<TableSkeleton columns={SKELETON_COLUMNS} rowCount={5} />}
          total={templates.length}
          shown={visibleTemplates.length}
          query={search}
          onClearQuery={() => setSearch('')}
          empty={{
            title: 'No templates yet',
            description: 'A template lists what a type of device sends and what your team fills in.',
            action: can.create && (
              <Button onClick={openCreate}>
                <PlusIcon /> Create template
              </Button>
            ),
          }}
        >
          <TemplatesTable templates={visibleTemplates} />
        </ListStates>
      </ListView>
      <TemplateDialogs />
    </PageContainer>
  );
}
