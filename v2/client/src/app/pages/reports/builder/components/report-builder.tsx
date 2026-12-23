import { ClockCounterClockwiseIcon, FlaskIcon, PaperPlaneTiltIcon, TrashIcon } from '@phosphor-icons/react';
import { useState, type ComponentProps } from 'react';

import { EmailPreview } from '@/app/pages/reports/builder/components/email-preview';
import { RecipientsPanel } from '@/app/pages/reports/builder/components/recipients-panel';
import { SchedulePanel } from '@/app/pages/reports/builder/components/schedule-panel';
import { SetupPanel } from '@/app/pages/reports/builder/components/setup-panel';
import { useReportBuilder, type ReportBuilder } from '@/app/pages/reports/builder/hooks/use-report-builder';
import { ReportDialogs } from '@/app/pages/reports/shared/components/report-dialogs';
import { useReportDialogs } from '@/app/pages/reports/shared/hooks/use-report-actions';
import {
  BUILDER_SECTIONS,
  type BuilderSection,
  type ReportDraft,
} from '@/app/pages/reports/shared/lib/report-draft';
import type { ReportDetail } from '@/app/pages/reports/shared/types';
import { BuilderSections } from '@/app/shared/components/builder/builder-sections';
import { MobileViewSwitch, type MobileView } from '@/app/shared/components/builder/mobile-view-switch';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { Indicator, PageHeader, type PageMenuItem } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';
import { cn } from '@/app/shared/utils/cn';

const SECTION_TITLES: Record<BuilderSection, string> = {
  setup: 'Details',
  recipients: 'Recipients',
  schedule: 'Schedule',
};

type ReportBuilderProps = {
  initialDraft: ReportDraft;
  /** The saved report, or undefined while creating one. */
  report: ReportDetail | undefined;
};

type SectionPanelProps = Pick<ReportBuilder, 'draft' | 'dispatch' | 'errorOf'> & {
  section: BuilderSection;
  nextRunAt: ComponentProps<typeof SchedulePanel>['nextRunAt'];
};

function SectionPanel({ section, draft, dispatch, errorOf, nextRunAt }: SectionPanelProps) {
  switch (section) {
    case 'setup':
      return <SetupPanel draft={draft} dispatch={dispatch} errorOf={errorOf} />;
    case 'schedule':
      return <SchedulePanel draft={draft} dispatch={dispatch} nextRunAt={nextRunAt} errorOf={errorOf} />;
    case 'recipients':
      return <RecipientsPanel draft={draft} dispatch={dispatch} errorOf={errorOf} />;
  }
}

export function ReportBuilderView({ initialDraft, report }: ReportBuilderProps) {
  const builder = useReportBuilder(initialDraft, report?.id);

  const { draft, isDirty, save, isSaving, preview, leaveGuard } = builder;

  const { dispatch, errorOf } = builder;

  const { can, openSend, openTest, openHistory, openDelete } = useReportDialogs();

  // Below lg the settings and the preview don't fit side by side, so one shows at a time.
  const [mobileView, setMobileView] = useState<MobileView>('edit');

  const readOnly = report ? !report.can_edit : !can.create;

  // Manual sends use the saved report, so unsaved edits are saved first.
  const saveThen = (next: () => void) => async () => {
    if (isDirty && !(await save({ quiet: true }))) {
      return;
    }
    next();
  };

  const menu: PageMenuItem[] = [];

  if (report && can.update) {
    menu.push({
      label: 'Send now',
      icon: PaperPlaneTiltIcon,
      onSelect: () => void saveThen(() => openSend(report.id))(),
    });
  }
  if (report) {
    menu.push({
      label: 'History',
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
              {report && can.update && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void saveThen(() => openTest(report.id))()}
                >
                  <FlaskIcon /> Send test
                </Button>
              )}
              <Button
                size="sm"
                onClick={() => void save()}
                loading={isSaving}
                disabled={!isDirty && Boolean(report)}
              >
                {report ? 'Save report' : 'Create report'}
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
            <BuilderSections
              sections={BUILDER_SECTIONS.map((section) => ({
                id: section,
                title: SECTION_TITLES[section],
                hasIssue: builder.issues.some((issue) => issue.section === section),
                content: (
                  <SectionPanel
                    section={section}
                    draft={draft}
                    dispatch={dispatch}
                    errorOf={errorOf}
                    nextRunAt={preview.rendered?.next_run_at}
                  />
                ),
              }))}
              openSections={builder.openSections}
              onToggle={builder.toggleSection}
              onNext={builder.revealSection}
              revealed={builder.revealed}
            />
          </fieldset>
        </aside>

        <div className={cn('min-h-0 flex-1 lg:flex', mobileView === 'preview' ? 'flex' : 'hidden')}>
          <EmailPreview preview={preview} />
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(leaveGuard.pendingHref)}
        onClose={leaveGuard.stay}
        onConfirm={leaveGuard.leave}
        title="Leave without saving?"
        description="Your changes to this report will be lost."
        confirmLabel="Discard changes"
        destructive
      />

      {report && <ReportDialogs reports={[report]} />}
    </PageContainer>
  );
}
