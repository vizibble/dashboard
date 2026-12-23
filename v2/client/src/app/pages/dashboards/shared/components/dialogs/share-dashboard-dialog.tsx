import { CheckIcon, CopyIcon } from '@phosphor-icons/react';
import { useState } from 'react';

import { useShareLink } from '@/app/pages/dashboards/shared/hooks/use-share-link';
import { shareUrl } from '@/app/pages/dashboards/shared/lib/share-link';
import type { DashboardDetail, ShareLink } from '@/app/pages/dashboards/shared/types';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { Spinner } from '@/app/shared/components/ui/spinner';
import { formatDate } from '@/app/shared/utils/time/format-date';

const EXPIRY_OPTIONS = [
  { value: 'never', label: 'Never', days: null },
  { value: '1', label: 'In 1 day', days: 1 },
  { value: '7', label: 'In 7 days', days: 7 },
  { value: '30', label: 'In 30 days', days: 30 },
] as const;

type ExpiryValue = (typeof EXPIRY_OPTIONS)[number]['value'];

type ShareDashboardDialogProps = {
  /** The dashboard to share; null = closed. */
  dashboard: DashboardDetail | null;
  onClose: () => void;
};

export function ShareDashboardDialog({ dashboard, onClose }: ShareDashboardDialogProps) {
  return (
    <Dialog open={dashboard !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {dashboard && <ShareDashboardBody dashboardId={dashboard.id} name={dashboard.name} />}
      </DialogContent>
    </Dialog>
  );
}

function ShareDashboardBody({ dashboardId, name }: { dashboardId: string; name: string }) {
  const { link, isLoading, isError, isSaving, create, turnOff } = useShareLink(dashboardId);

  const [expiry, setExpiry] = useState<ExpiryValue>('never');

  // Both break the link people already have, so ask first.
  const [confirming, setConfirming] = useState<'off' | 'replace'>();

  const days = EXPIRY_OPTIONS.find((option) => option.value === expiry)?.days ?? null;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Share “{name}”</DialogTitle>
        <DialogDescription>
          Anyone with the link can view this dashboard without signing in. They can change the time range, but
          can&apos;t edit it or see anything else in your organisation.
        </DialogDescription>
      </DialogHeader>

      <ShareLinkState link={link} isLoading={isLoading} isError={isError} />

      <Field>
        <FieldLabel htmlFor="share-expiry">{link ? 'New link expires' : 'Link expires'}</FieldLabel>
        <Select value={expiry} onValueChange={(value) => setExpiry(toExpiry(value))}>
          <SelectTrigger id="share-expiry" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EXPIRY_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <DialogFooter>
        {link && (
          <Button
            variant="ghost"
            className="text-destructive sm:mr-auto"
            disabled={isSaving}
            onClick={() => setConfirming('off')}
          >
            Turn off link
          </Button>
        )}
        <DialogClose asChild>
          <Button variant="ghost">Close</Button>
        </DialogClose>
        <Button
          disabled={isLoading}
          loading={isSaving}
          onClick={() => (link ? setConfirming('replace') : void create(days))}
        >
          {link ? 'Replace link' : 'Create link'}
        </Button>
      </DialogFooter>

      <ConfirmDialog
        open={confirming !== undefined}
        onClose={() => setConfirming(undefined)}
        onConfirm={() => {
          void (confirming === 'off' ? turnOff() : create(days));
          setConfirming(undefined);
        }}
        title={confirming === 'off' ? 'Turn off link?' : 'Replace link?'}
        description="People using the current link will lose access."
        confirmLabel={confirming === 'off' ? 'Turn off link' : 'Replace link'}
        destructive
      />
    </>
  );
}

function toExpiry(value: string): ExpiryValue {
  return EXPIRY_OPTIONS.find((option) => option.value === value)?.value ?? 'never';
}

function ShareLinkState({
  link,
  isLoading,
  isError,
}: {
  link: ShareLink | null | undefined;
  isLoading: boolean;
  isError: boolean;
}) {
  if (isLoading) {
    return (
      <div className="text-muted-foreground flex items-center gap-2 text-sm">
        <Spinner aria-hidden="true" />
        Loading link…
      </div>
    );
  }
  if (isError) {
    return <p className="text-destructive text-sm">Couldn&apos;t load the current link.</p>;
  }
  if (!link) {
    return <p className="text-muted-foreground text-sm">This dashboard isn&apos;t shared.</p>;
  }

  return <ShareLinkField link={link} />;
}

function ShareLinkField({ link }: { link: ShareLink }) {
  const [copied, setCopied] = useState(false);

  const url = shareUrl(link.token);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Clipboard can be blocked; the field stays selectable.
    }
  };

  return (
    <Field>
      <FieldLabel htmlFor="share-url">Link</FieldLabel>
      <div className="flex gap-2">
        <Input
          id="share-url"
          readOnly
          value={url}
          aria-describedby="share-url-expiry"
          onFocus={(event) => event.currentTarget.select()}
          className="font-mono text-xs"
        />
        <Button variant="outline" onClick={() => void copy()}>
          {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <p id="share-url-expiry" className="text-muted-foreground text-xs">
        {link.expires_at ? `Expires ${formatDate(link.expires_at)}` : 'Never expires'}
      </p>
    </Field>
  );
}
