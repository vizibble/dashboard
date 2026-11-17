import {
  ClockCounterClockwiseIcon,
  EnvelopeSimpleIcon,
  FlaskIcon,
  PaperPlaneTiltIcon,
  PauseIcon,
  PlayIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useState } from 'react';

import { AddBlockMenu } from '@/app/pages/reports/builder/components/add-block-menu';
import { BlockInspector } from '@/app/pages/reports/builder/components/block-inspector';
import { BlockOutline } from '@/app/pages/reports/builder/components/block-outline';
import { DesignPanel } from '@/app/pages/reports/builder/components/design-panel';
import { EmailPreview } from '@/app/pages/reports/builder/components/email-preview';
import { MobileViewSwitch, type MobileView } from '@/app/pages/reports/builder/components/mobile-view-switch';
import { RecipientsPanel } from '@/app/pages/reports/builder/components/recipients-panel';
import { ReportSections } from '@/app/pages/reports/builder/components/report-sections';
import { SchedulePanel } from '@/app/pages/reports/builder/components/schedule-panel';
import { SetupPanel } from '@/app/pages/reports/builder/components/setup-panel';
import { useReportBuilder, type ReportBuilder } from '@/app/pages/reports/builder/hooks/use-report-builder';
import { ReportDialogs } from '@/app/pages/reports/shared/components/report-dialogs';
import { useReportDialogs, useReportQuickActions } from '@/app/pages/reports/shared/hooks/use-report-actions';
import {
  BUILDER_SECTIONS,
  blockIssue,
  createBlock,
  type BuilderSection,
  type ReportDraft,
} from '@/app/pages/reports/shared/lib/report-draft';
import type { ReportDetail } from '@/app/pages/reports/shared/types';
import { ConfirmDialog } from '@/app/shared/components/confirm-dialog';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { Indicator, PageHeader, type PageMenuItem } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';
import { cn } from '@/app/shared/utils/cn';

const SECTION_TITLES: Record<BuilderSection, string> = {
  setup: 'Details',
  content: 'Content',
  recipients: 'Recipients',
  schedule: 'Schedule',
  design: 'Design',
};

type ReportBuilderProps = {
  initialDraft: ReportDraft;
  /** The saved report, or undefined while creating one. */
  report: ReportDetail | undefined;
};

function SectionPanel({
  builder,
  section,
  readOnly,
}: {
  builder: ReportBuilder;
  section: BuilderSection;
  readOnly: boolean;
}) {
  const { draft, dispatch, selectedBlock, select, preview } = builder;

  switch (section) {
    case 'setup':
      return <SetupPanel draft={draft} dispatch={dispatch} periodLabel={preview.rendered?.period_label} />;
    case 'content':
      if (selectedBlock) {
        return <BlockInspector entry={selectedBlock} dispatch={dispatch} select={select} />;
      }

      return (
        <>
          <BlockOutline blocks={draft.blocks} readOnly={readOnly} dispatch={dispatch} select={select} />
          <AddBlockMenu
            disabled={readOnly}
            onAdd={(type) => {
              const block = createBlock(type);

              dispatch({ type: 'add-block', block });
              select(block.key);
            }}
          />
        </>
      );
    case 'schedule':
      return <SchedulePanel draft={draft} dispatch={dispatch} nextRunAt={preview.rendered?.next_run_at} />;
    case 'recipients':
      return <RecipientsPanel draft={draft} dispatch={dispatch} />;
    case 'design':
      return <DesignPanel draft={draft} dispatch={dispatch} />;
  }
}

export function ReportBuilderView({ initialDraft, report }: ReportBuilderProps) {
  const builder = useReportBuilder(initialDraft, report?.id);

  const { draft, isDirty, save, isSaving, sendTestToMe, isSendingTest, preview, leaveGuard } = builder;

  const { can, openSend, openTest, openHistory, openDelete } = useReportDialogs();

  const { toggle } = useReportQuickActions();

  // Below lg the settings and the preview don't fit side by side, so one shows at a time.
  const [mobileView, setMobileView] = useState<MobileView>('edit');

  const readOnly = report ? !report.can_edit : !can.create;

  const incompleteBlocks = draft.blocks.filter((entry) => blockIssue(entry.block) !== null).length;

  // Manual sends use the saved report, so unsaved edits are saved first.
  const saveThen = (next: () => void) => async () => {
    if (isDirty && !(await save({ quiet: true }))) {
      return;
    }
    next();
  };

  const menu: PageMenuItem[] = [];

  if (report && can.update) {
    menu.push(
      {
        label: 'Send now',
        icon: PaperPlaneTiltIcon,
        onSelect: () => void saveThen(() => openSend(report.id))(),
      },
      {
        label: 'Send test to another address',
        icon: EnvelopeSimpleIcon,
        onSelect: () => void saveThen(() => openTest(report.id))(),
      },
      {
        label: report.enabled ? 'Pause schedule' : 'Resume schedule',
        icon: report.enabled ? PauseIcon : PlayIcon,
        onSelect: () => void toggle(report.id, !report.enabled),
        disabled: isDirty,
      },
    );
  }
  if (report) {
    menu.push({
      label: 'Delivery history',
      icon: ClockCounterClockwiseIcon,
      onSelect: () => openHistory(report.id),
    });
  }
  if (report && can.delete) {
    menu.push({
      label: 'Delete report',
      icon: TrashIcon,
      destructive: true,
      onSelect: () => openDelete(report.id),
    });
  }

  const status = isDirty ? <Indicator tone="orange">Unsaved changes</Indicator> : undefined;

  return (
    <PageContainer className="h-full gap-4 overflow-hidden pb-20 md:pb-4">
      <PageHeader
        title={draft.name.trim() || (report ? report.name : 'New report')}
        back={{ to: '/reports', label: 'Reports' }}
        status={status ?? (report && !report.enabled ? <Indicator tone="gray">Paused</Indicator> : undefined)}
        menu={menu}
        actions={
          !readOnly && (
            <>
              <Button size="sm" variant="outline" loading={isSendingTest} onClick={() => void sendTestToMe()}>
                <FlaskIcon /> Send test to me
              </Button>
              {!report && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isSaving}
                  onClick={() => void save({ enabled: false })}
                >
                  Save as draft
                </Button>
              )}
              <Button
                size="sm"
                onClick={() => void save()}
                loading={isSaving}
                disabled={!isDirty && Boolean(report)}
              >
                {report ? 'Save' : 'Create report'}
              </Button>
            </>
          )
        }
      />

      <MobileViewSwitch value={mobileView} onChange={setMobileView} />

      {/* Fills the rest of the screen; the settings and the email each scroll on their own. */}
      <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(340px,420px)_1fr] lg:gap-6">
        <aside
          aria-label="Report settings"
          className={cn(
            'min-h-0 min-w-0 flex-1 scrollbar-none flex-col overflow-y-auto lg:flex',
            mobileView === 'edit' ? 'flex' : 'hidden',
          )}
        >
          <fieldset disabled={readOnly} className="min-w-0 pb-4">
            <ReportSections
              sections={BUILDER_SECTIONS.map((section) => ({
                id: section,
                title: SECTION_TITLES[section],
                optional: section === 'design',
                hasIssue: builder.issues.some((issue) => issue.section === section),
                content: <SectionPanel builder={builder} section={section} readOnly={readOnly} />,
              }))}
              openSections={builder.openSections}
              onToggle={builder.toggleSection}
              onNext={builder.revealSection}
              revealed={builder.revealed}
            />
          </fieldset>
        </aside>

        <div className={cn('min-h-0 flex-1 lg:flex', mobileView === 'preview' ? 'flex' : 'hidden')}>
          <EmailPreview
            preview={preview}
            incompleteBlocks={incompleteBlocks}
            selectedIndex={builder.selectedPreviewIndex}
            onSelectBlock={(index) => {
              builder.selectFromPreview(index);
              setMobileView('edit');
            }}
          />
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(leaveGuard.pendingHref)}
        onClose={leaveGuard.stay}
        onConfirm={leaveGuard.leave}
        title="Leave without saving?"
        description="Your changes to this report haven't been saved and will be lost."
        confirmLabel="Discard changes"
        destructive
      />

      {report && <ReportDialogs reports={[report]} />}
    </PageContainer>
  );
}
