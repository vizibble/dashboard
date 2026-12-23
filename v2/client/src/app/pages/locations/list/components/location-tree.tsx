import {
  CaretDownIcon,
  CaretRightIcon,
  DotsThreeIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import type { KeyboardEvent } from 'react';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { useLocationActions } from '@/app/pages/locations/shared/hooks/use-location-actions';
import type { LocationTreeNode } from '@/app/pages/locations/shared/lib/build-location-tree';
import { getLocationType } from '@/app/pages/locations/shared/lib/location-type';
import { RowActions } from '@/app/shared/components/table/row-actions';
import { Button } from '@/app/shared/components/ui/button';

interface LocationTreeProps {
  nodes: LocationTreeNode[];
  /** Expand everything, e.g. while searching so matches are visible. */
  forceExpanded?: boolean;
}

interface VisibleItem {
  id: string;
  parentId: string | null;
  hasChildren: boolean;
  isExpanded: boolean;
}

/**
 * WAI-ARIA tree: one tab stop, arrow keys move between rows, Right/Left expand and collapse,
 * Enter opens the location. Tab from a row reaches that row's actions menu.
 */
export function LocationTree({ nodes, forceExpanded = false }: LocationTreeProps) {
  const navigate = useNavigate();

  const { openCreate, openRename, openDelete, can } = useLocationActions();

  // Expanded by default so every location is visible on first load.
  const [collapsedNodes, setCollapsedNodes] = useState<Record<string, boolean>>({});

  const [activeId, setActiveId] = useState<string | null>(null);

  const itemRefs = useRef(new Map<string, HTMLLIElement>());

  const isExpanded = (id: string) => forceExpanded || !collapsedNodes[id];

  const setExpanded = (id: string, expanded: boolean) => {
    setCollapsedNodes((prev) => ({ ...prev, [id]: !expanded }));
  };

  // Rows in on-screen order, used for arrow-key movement.
  const visibleItems: VisibleItem[] = [];

  const collect = (items: LocationTreeNode[], parentId: string | null) => {
    for (const { location, children } of items) {
      const expanded = children.length > 0 && isExpanded(location.id);

      visibleItems.push({
        id: location.id,
        parentId,
        hasChildren: children.length > 0,
        isExpanded: expanded,
      });
      if (expanded) {
        collect(children, location.id);
      }
    }
  };

  collect(nodes, null);

  // Keep exactly one row tabbable even if the active row was filtered or collapsed away.
  const tabbableId = visibleItems.some((item) => item.id === activeId)
    ? activeId
    : (visibleItems[0]?.id ?? null);

  const focusItem = (id: string | undefined) => {
    if (!id) {
      return;
    }
    setActiveId(id);
    itemRefs.current.get(id)?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    // Only handle keys on the row itself, not on the actions button inside it.
    const target = event.target;

    if (!(target instanceof HTMLElement) || target.getAttribute('role') !== 'treeitem') {
      return;
    }

    const index = visibleItems.findIndex((item) => item.id === target.dataset.id);

    const current = visibleItems[index];

    if (!current) {
      return;
    }

    let handled = true;

    switch (event.key) {
      case 'ArrowDown':
        focusItem(visibleItems[index + 1]?.id);
        break;
      case 'ArrowUp':
        focusItem(visibleItems[index - 1]?.id);
        break;
      case 'Home':
        focusItem(visibleItems[0]?.id);
        break;
      case 'End':
        focusItem(visibleItems[visibleItems.length - 1]?.id);
        break;
      case 'ArrowRight':
        if (current.hasChildren && !current.isExpanded) {
          setExpanded(current.id, true);
        } else if (current.isExpanded) {
          focusItem(visibleItems[index + 1]?.id);
        }
        break;
      case 'ArrowLeft':
        if (current.isExpanded && !forceExpanded) {
          setExpanded(current.id, false);
        } else if (current.parentId) {
          focusItem(current.parentId);
        }
        break;
      case 'Enter':
        void navigate(`/locations/${current.id}`);
        break;
      default:
        handled = false;
    }

    if (handled) {
      event.preventDefault();
    }
  };

  const renderNodes = (items: LocationTreeNode[], level: number) =>
    items.map(({ location, children }, index) => {
      const hasChildren = children.length > 0;

      const expanded = hasChildren && isExpanded(location.id);

      const isTabbable = tabbableId === location.id;

      const canAddChild = can.create && location.can_have_children;

      return (
        <li
          key={location.id}
          ref={(element) => {
            if (element) {
              itemRefs.current.set(location.id, element);
            } else {
              itemRefs.current.delete(location.id);
            }
          }}
          role="treeitem"
          data-id={location.id}
          tabIndex={isTabbable ? 0 : -1}
          aria-selected={false}
          aria-expanded={hasChildren ? expanded : undefined}
          aria-level={level}
          aria-setsize={items.length}
          aria-posinset={index + 1}
          aria-label={`${location.name}, ${getLocationType(location).label.toLowerCase()}`}
          onFocus={(event) => {
            if (event.target === event.currentTarget) {
              setActiveId(location.id);
            }
          }}
          className="group/item relative list-none focus-visible:outline-none"
        >
          <div className="hover:bg-muted/50 group-focus-visible/item:bg-muted/50 group-focus-visible/item:ring-ring flex min-h-10 items-center gap-1.5 rounded-md px-2 py-1 transition-colors group-focus-visible/item:ring-2 group-focus-visible/item:ring-inset">
            {hasChildren ? (
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setExpanded(location.id, !expanded)}
                disabled={forceExpanded}
                className="tap-target text-muted-foreground flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md disabled:cursor-default"
                aria-hidden="true"
              >
                {expanded ? (
                  <CaretDownIcon size={14} weight="bold" />
                ) : (
                  <CaretRightIcon size={14} weight="bold" />
                )}
              </button>
            ) : (
              <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center">
                <span className="bg-muted-foreground/40 size-1.5 rounded-full" />
              </span>
            )}

            <Link
              to={`/locations/${location.id}`}
              tabIndex={-1}
              className="text-foreground hover:text-primary group-focus-visible/item:text-primary inline-flex min-w-0 flex-1 items-center text-sm font-medium transition-colors"
            >
              <span className="min-w-0 truncate">{location.name}</span>
            </Link>

            <RowActions
              label={location.name}
              trigger={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  tabIndex={isTabbable ? 0 : -1}
                  className="text-muted-foreground hover:bg-muted/80 hover:text-foreground size-8 shrink-0"
                  aria-label={`Actions for ${location.name}`}
                  onClick={(event) => event.stopPropagation()}
                >
                  <DotsThreeIcon size={18} weight="bold" aria-hidden="true" />
                </Button>
              }
              actions={[
                can.update && {
                  key: 'rename',
                  label: 'Rename',
                  icon: <PencilSimpleIcon size={14} />,
                  onClick: () => openRename(location.id),
                },
                canAddChild && {
                  key: 'create-sub',
                  label: 'Add sub-location',
                  icon: <PlusIcon size={14} />,
                  onClick: () => openCreate(location.id),
                },
                can.delete && 'separator',
                can.delete && {
                  key: 'delete',
                  label: 'Delete',
                  icon: <TrashIcon size={14} />,
                  destructive: true,
                  onClick: () => openDelete(location.id),
                },
              ]}
            />
          </div>

          {expanded && (
            <ul role="group" className="border-border/60 ml-2 border-l pl-1.5 sm:ml-4 sm:pl-3">
              {renderNodes(children, level + 1)}
            </ul>
          )}
        </li>
      );
    });

  return (
    <ul role="tree" aria-label="Location hierarchy" className="space-y-0.5 p-2" onKeyDown={handleKeyDown}>
      {renderNodes(nodes, 1)}
    </ul>
  );
}
