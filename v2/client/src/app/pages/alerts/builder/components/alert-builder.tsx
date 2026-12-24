import { ClockCounterClockwiseIcon, FlaskIcon, TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';

import { ConditionPanel, RecipientsPanel } from '@/app/pages/alerts/builder/components/alert-panels';
import { AlertPreview } from '@/app/pages/alerts/builder/components/alert-preview';
import { useAlertBuilder, type AlertBuilder } from '@/app/pages/alerts/builder/hooks/use-alert-builder';
import { AlertDialogs } from '@/app/pages/alerts/shared/components/alert-dialogs';
import { useAlertDialogs } from '@/app/pages/alerts/shared/hooks/use-alert-actions';
import {
  ALERT_SECTIONS,
  type AlertDraft,
  type AlertSection,
} from '@/app/pages/alerts/shared/lib/alert-draft';
import type { AlertDetail } from '@/app/pages/alerts/shared/types';
import { BuilderSections } from '@/app/shared/components/builder/builder-sections';
import { MobileViewSwitch, type MobileView } from '@/app/shared/components/builder/mobile-view-switch';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { Indicator, PageHeader, type PageMenuItem } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';
import { cn } from '@/app/shared/utils/cn';

const SECTION_TITLES: Record<AlertSection, string> = {
  condition: 'Condition',
  recipients: 'Recipients',
};

type SectionPanelProps = Pick<
  AlertBuilder,
  'draft' | 'patch' | 'setFrequency' | 'suggestedName' | 'errorOf'
> & { section: AlertSection };

function SectionPanel({ section, draft, patch, setFrequency, suggestedName, errorOf }: SectionPanelProps) {
  switch (section) {
    case 'condition':
      return (
        <ConditionPanel
          draft={draft}
          patch={patch}
          setFrequency={setFrequency}
          suggestedName={suggestedName}
          errorOf={errorOf}
        />
      );
    case 'recipients':
      return <RecipientsPanel draft={draft} patch={patch} errorOf={errorOf} />;
  }
}

type AlertBuilderViewProps = {
  initialDraft: AlertDraft;
  /** The saved alert, or undefined while creating one. */
  alert: AlertDetail | undefined;
};

export function AlertBuilderView({ initialDraft, alert }: AlertBuilderViewProps) {
  const builder = useAlertBuilder(initialDraft, alert?.id);

  const { draft, isDirty, save, isSaving, sendTestToMe, isSendingTest, leaveGuard } = builder;

  const { patch, setFrequency, suggestedName, errorOf } = builder;

  const { can, openHistory, openDelete } = useAlertDialogs();

  // Below lg the settings and the preview don't fit side by side, so one shows at a time.
  const [mobileView, setMobileView] = useState<MobileView>('edit');

  const readOnly = alert ? !alert.can_edit : !can.create;

  const menu: PageMenuItem[] = [];

  if (alert) {
    menu.push({ label: 'History', icon: ClockCounterClockwiseIcon, onSelect: () => openHistory(alert.id) });
  }
  if (alert && can.delete) {
    menu.push({
      label: 'Delete alert',
      icon: TrashIcon,
      destructive: true,
      onSelect: () => openDelete(alert.id),
    });
  }

  let status;

  if (isDirty) {
    status = <Indicator tone="orange">Unsaved changes</Indicator>;
  } else if (alert && !alert.enabled) {
    status = <Indicator tone="gray">Paused</Indicator>;
  }

  return (
    <PageContainer className="h-full gap-4 overflow-hidden pb-20 md:pb-4">
      <PageHeader
        title={draft.name.trim() || (alert ? alert.name : 'New alert')}
        back={{ to: '/alerts', label: 'Alerts' }}
        status={status}
        menu={menu}
        actions={
          !readOnly && (
            <>
              {alert && (
                <Button
                  size="sm"
                  variant="outline"
                  loading={isSendingTest}
                  onClick={() => void sendTestToMe()}
                >
                  <FlaskIcon /> Send test
                </Button>
              )}
              <Button
                size="sm"
                onClick={() => void save()}
                loading={isSaving}
                disabled={!isDirty && Boolean(alert)}
              >
                {alert ? 'Save alert' : 'Create alert'}
              </Button>
            </>
          )
        }
      />

      <MobileViewSwitch value={mobileView} onChange={setMobileView} />

      {/* Fills the rest of the screen; the settings and the preview each scroll on their own. */}
      <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(340px,420px)_1fr] lg:gap-6">
        <aside
          aria-label="Alert settings"
          className={cn(
            'min-h-0 min-w-0 flex-1 flex-col overflow-y-auto pr-1 lg:flex',
            mobileView === 'edit' ? 'flex' : 'hidden',
          )}
        >
          <fieldset disabled={readOnly} className="min-w-0 pb-4">
            <BuilderSections
              sections={ALERT_SECTIONS.map((section) => ({
                id: section,
                title: SECTION_TITLES[section],
                hasIssue: builder.issues.some((issue) => issue.section === section),
                content: (
                  <SectionPanel
                    section={section}
                    draft={draft}
                    patch={patch}
                    setFrequency={setFrequency}
                    suggestedName={suggestedName}
                    errorOf={errorOf}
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

        <div
          className={cn(
            'min-h-0 flex-1 flex-col overflow-y-auto lg:flex',
            mobileView === 'preview' ? 'flex' : 'hidden',
          )}
        >
          <AlertPreview check={builder.check} />
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(leaveGuard.pendingHref)}
        onClose={leaveGuard.stay}
        onConfirm={leaveGuard.leave}
        title="Leave without saving?"
        description="Your changes to this alert will be lost."
        confirmLabel="Discard changes"
        destructive
      />

      {alert && <AlertDialogs alerts={[alert]} />}
    </PageContainer>
  );
}
