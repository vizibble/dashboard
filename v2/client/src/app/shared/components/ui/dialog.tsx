import { XIcon } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import * as React from 'react';

import { Button } from '@/app/shared/components/ui/button';
import { useOpenState } from '@/app/shared/hooks/use-open-state';
import { cn } from '@/app/shared/utils/cn';
import { transition } from '@/app/shared/utils/motion';

const DialogOpenContext = React.createContext(false);

const fieldValue = (field: HTMLInputElement) =>
  field.type === 'checkbox' || field.type === 'radio' ? String(field.checked) : field.value;

function Dialog({
  open,
  defaultOpen,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  const [isOpen, setOpen] = useOpenState(open, defaultOpen, onOpenChange);

  return (
    <DialogOpenContext.Provider value={isOpen}>
      <DialogPrimitive.Root data-slot="dialog" open={isOpen} onOpenChange={setOpen} {...props} />
    </DialogOpenContext.Provider>
  );
}

function DialogTrigger({ ...props }: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ ...props }: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({ ...props }: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay data-slot="dialog-overlay" forceMount asChild {...props}>
      <motion.div
        className={cn('fixed inset-0 z-50 bg-black/50', className)}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: transition.enter }}
        exit={{ opacity: 0, transition: transition.exit }}
      />
    </DialogPrimitive.Overlay>
  );
}

function DialogContent({
  className,
  children,
  showClose = true,
  onEscapeKeyDown,
  onOpenAutoFocus,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showClose?: boolean;
}) {
  const open = React.useContext(DialogOpenContext);

  // Escape and X ask first while a field differs from how it was. Cancel is a clear choice, so it doesn't.
  // Each field's value is noted on focus; typing and then erasing it is not a change.
  const before = React.useRef(new Map<HTMLInputElement, string | null>());

  const changed = () =>
    [...before.current].some(([field, value]) => value === null || fieldValue(field) !== value);

  React.useEffect(() => {
    if (!open) {
      before.current.clear();
    }
  }, [open]);

  const [asking, setAsking] = React.useState(false);

  return (
    <AnimatePresence>
      {open && (
        <DialogPrimitive.Portal forceMount data-slot="dialog-portal">
          <DialogOverlay />
          {/* A stray tap outside must not throw away what was typed; Cancel, X and Escape close. */}
          <DialogPrimitive.Content
            data-slot="dialog-content"
            forceMount
            asChild
            onInteractOutside={(event) => event.preventDefault()}
            onOpenAutoFocus={(event) => {
              setAsking(false);
              onOpenAutoFocus?.(event);
            }}
            onEscapeKeyDown={(event) => {
              onEscapeKeyDown?.(event);
              if (!event.defaultPrevented && changed()) {
                event.preventDefault();
                setAsking((value) => !value);
              }
            }}
            {...props}
          >
            <motion.div
              className={cn(
                'bg-background fixed top-[50%] left-[50%] z-50 grid max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] translate-[-50%] grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto overscroll-contain rounded-2xl border p-6 shadow-xl sm:max-w-lg',
                className,
                // The prompt brings its own buttons, so the form's row steps aside.
                asking && '**:data-[slot=dialog-footer]:hidden',
              )}
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                transition: transition.dialog,
              }}
              exit={{
                opacity: 0,
                y: 6,
                scale: 0.96,
                transition: transition.exit,
              }}
              onFocus={(event) => {
                const field = event.target as unknown as HTMLInputElement;

                if (!before.current.has(field)) {
                  before.current.set(field, fieldValue(field));
                }
              }}
              onInput={(event) => {
                // A field that was never focused has no known start value, so treat it as changed.
                const field = event.target as HTMLInputElement;

                if (!before.current.has(field)) {
                  before.current.set(field, null);
                }
              }}
            >
              {children}
              {asking && (
                <div
                  role="alert"
                  className="bg-background sticky -bottom-6 z-10 -mx-6 -mb-6 flex flex-wrap items-center justify-end gap-2 border-t p-4"
                >
                  <p className="mr-auto text-sm font-medium">Discard what you typed?</p>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setAsking(false)}>
                    Keep editing
                  </Button>
                  <DialogPrimitive.Close asChild>
                    <Button type="button" variant="destructive" size="sm">
                      Discard
                    </Button>
                  </DialogPrimitive.Close>
                </div>
              )}
              {showClose && (
                <DialogPrimitive.Close
                  onClick={(event) => {
                    if (changed()) {
                      event.preventDefault();
                      setAsking(true);
                    }
                  }}
                  className="text-muted-foreground hover:text-foreground hover:bg-accent/50 focus-visible:ring-ring/50 transition-interactive press tap-target absolute top-3 right-3 flex size-8 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-[3px] disabled:pointer-events-none"
                >
                  <XIcon className="size-4" />
                  <span className="sr-only">Close</span>
                </DialogPrimitive.Close>
              )}
            </motion.div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      )}
    </AnimatePresence>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="dialog-header" className={cn('flex flex-col gap-1.5 text-left', className)} {...props} />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  );
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn('pr-6 text-lg leading-tight font-semibold tracking-tight wrap-break-word', className)}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
