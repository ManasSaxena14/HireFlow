'use client';

import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { TRACKER_STATUSES, type TrackedApplication, type TrackerStatus } from '@hireflow/shared';
import { clsx } from 'clsx';
import { GripVertical, MapPin } from 'lucide-react';
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/components/ui/toast';
import { avatarColor, timeAgo } from '@/lib/format';
import { setBoardBusy } from '@/lib/live';
import { STATUS_COLORS, STATUS_LABELS } from '@/lib/tracker';
import { useCardFlights } from './use-card-flights';

function CompanyAvatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="font-display grid size-9 shrink-0 place-items-center rounded-[10px] text-base font-semibold text-on-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.3),inset_0_-1px_0_rgb(0_0_0/0.15)]"
      style={{ background: avatarColor(name) }}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function CardExtras({ application }: { application: TrackedApplication }) {
  return (
    <>
      {application.location && (
        <p className="mt-3 flex items-center gap-1.5 truncate text-[13px] text-muted">
          <MapPin aria-hidden className="size-3.5 shrink-0" />
          {application.location}
        </p>
      )}
      {application.tags.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-1.5">
          {application.tags.slice(0, 3).map((tag) => (
            <li
              key={tag}
              className="rounded-md border border-line bg-canvas px-2 py-0.5 font-mono text-[11px] text-muted"
            >
              {tag}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Card({
  application,
  index,
  onOpen,
  onMove,
}: {
  application: TrackedApplication;
  index: number;
  onOpen: (id: string) => void;
  onMove: (id: string, status: TrackerStatus) => void;
}) {
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: application.id,
    data: { status: application.status },
  });

  return (
    <li
      ref={setNodeRef}
      {...listeners}
      data-testid="board-card"
      data-card-id={application.id}
      data-card-status={application.status}
      style={{ animationDelay: `${Math.min(index, 6) * 45}ms` }}
      className={clsx(
        'group card-lift animate-card-in relative touch-manipulation select-none rounded-xl bg-raised p-3.5 shadow-[0_0_0_1px_var(--color-line),inset_0_1px_0_rgb(255_255_255/0.035)] before:absolute before:inset-y-3 before:left-0 before:w-[2px] before:rounded-full before:bg-(--status) before:opacity-0 before:transition-opacity hover:before:opacity-100',
        isDragging && 'opacity-30',
      )}
    >
      <div className="flex items-start gap-3">
        <CompanyAvatar name={application.companyName} />
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onOpen(application.id)}
            className="block w-full text-left text-[14px] leading-snug font-semibold tracking-[-0.005em] transition-colors hover:text-accent"
          >
            {application.title}
          </button>
          <p className="mt-0.5 truncate text-[13px] text-muted">{application.companyName}</p>
        </div>
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          aria-label={`Drag ${application.title}`}
          className="-mt-1 -mr-1.5 grid size-7 shrink-0 cursor-grab place-items-center rounded-control text-subtle opacity-0 group-hover:opacity-100 hover:text-fg focus-visible:opacity-100"
        >
          <GripVertical aria-hidden className="size-4" />
        </button>
      </div>
      <CardExtras application={application} />
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-dashed border-line pt-2.5">
        <span className="flex min-w-0 items-center gap-2 font-mono text-[11px] whitespace-nowrap text-subtle">
          {timeAgo(application.updatedAt)}
          {application.linked && (
            <span
              title="This card moves by itself as the company's hiring goes on"
              className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2 py-0.5 font-sans text-[11px] font-semibold text-accent"
            >
              <span
                aria-hidden
                className="station station-live size-1.5 text-accent [box-shadow:none]"
              />
              Live
            </span>
          )}
        </span>
        <label className="min-w-0">
          <span className="sr-only">Move {application.title} to</span>
          <select
            value={application.status}
            onMouseDown={(event) => event.stopPropagation()}
            onTouchStart={(event) => event.stopPropagation()}
            onChange={(event) => onMove(application.id, event.target.value as TrackerStatus)}
            className="max-w-28 rounded-md border border-transparent bg-transparent py-0.5 text-right text-xs font-medium text-muted transition-colors hover:border-line-strong hover:text-fg focus:border-line-strong"
          >
            {TRACKER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
      </div>
    </li>
  );
}

function Column({
  status,
  index,
  items,
  dragging,
  onOpen,
  onMove,
}: {
  status: TrackerStatus;
  index: number;
  dragging: boolean;
  items: TrackedApplication[];
  onOpen: (id: string) => void;
  onMove: (id: string, status: TrackerStatus) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <section
      ref={setNodeRef}
      aria-label={STATUS_LABELS[status]}
      data-testid={`column-${status}`}
      style={
        {
          '--status': STATUS_COLORS[status],
          animationDelay: `${index * 55}ms`,
        } as CSSProperties
      }
      className={clsx(
        'animate-fade-up flex min-h-[60dvh] min-w-72 flex-1 flex-col max-lg:snap-start rounded-panel border transition-[border-color,background-color,box-shadow] duration-300 lg:min-h-0 lg:min-w-52',
        isOver
          ? 'border-(--status)/60 bg-(--status)/[0.05] shadow-[0_0_0_4px_color-mix(in_srgb,var(--status)_14%,transparent)]'
          : 'border-line bg-sunken/55',
      )}
    >
      {/* Each column is a stop on the route. The rail runs on to the next one. */}
      <div aria-hidden className="relative h-0 shrink-0">
        <span className="absolute top-[-1px] left-4 h-px w-[calc(100%-1rem)] bg-gradient-to-r from-(--status) to-transparent" />
      </div>
      <h2 className="flex shrink-0 items-center gap-2.5 px-4 pt-4 pb-3 text-[14px] font-semibold tracking-[-0.005em]">
        <span
          aria-hidden
          className={clsx(
            'station size-2 text-(--status) [box-shadow:none]',
            isOver && 'station-live',
          )}
        />
        {STATUS_LABELS[status]}
        <span
          key={items.length}
          className="animate-pop ml-auto grid h-5 min-w-5 place-items-center rounded-md bg-overlay px-1.5 font-mono text-[11px] font-medium text-muted tabular-nums"
        >
          {items.length}
        </span>
      </h2>
      <ul className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-2.5 pt-0">
        {items.map((application, position) => (
          <Card
            key={application.id}
            application={application}
            index={position}
            onOpen={onOpen}
            onMove={onMove}
          />
        ))}
        {dragging && isOver && (
          <li
            aria-hidden
            className="animate-card-in grid min-h-20 place-items-center rounded-xl border border-dashed border-(--status)/70 bg-(--status)/[0.06] text-[13px] font-medium text-(--status)"
          >
            Drop here
          </li>
        )}
      </ul>
    </section>
  );
}

export function KanbanBoard({
  applications,
  onOpen,
  onMove,
}: {
  applications: TrackedApplication[];
  onOpen: (id: string) => void;
  onMove: (id: string, status: TrackerStatus) => void;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const launch = useCardFlights(boardRef, (status) => {
    if (status === 'offer') toast('Well done! You got an offer.');
  });
  const moveWithFlight = (id: string, status: TrackerStatus, from?: DOMRect) => {
    launch(id, status, from);
    onMove(id, status);
  };
  const sensors = useSensors(
    // A card only starts to drag after a small move, so a normal click still works.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // On a phone, a swipe scrolls the board and a long press picks up the card.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const columns = useMemo(() => {
    const grouped = new Map<TrackerStatus, TrackedApplication[]>(
      TRACKER_STATUSES.map((status) => [status, []]),
    );
    for (const application of applications) grouped.get(application.status)?.push(application);
    return grouped;
  }, [applications]);

  const active = applications.find((application) => application.id === activeId);

  // Pause the live refresh while a card is held, so nothing jumps in the person's hand.
  useEffect(() => {
    setBoardBusy(activeId !== null);
    return () => setBoardBusy(false);
  }, [activeId]);

  const handleDragStart = (event: DragStartEvent) => setActiveId(String(event.active.id));
  const handleDragEnd = ({ active: dragged, over }: DragEndEvent) => {
    setActiveId(null);
    const target = over?.id as TrackerStatus | undefined;
    if (target && dragged.data.current?.status !== target) {
      moveWithFlight(String(dragged.id), target, overlayRef.current?.getBoundingClientRect());
    }
  };

  return (
    <DndContext
      sensors={sensors}
      // The card drops into the column under the pointer, and the board only scrolls
      // when the pointer is close to its edge.
      collisionDetection={pointerWithin}
      autoScroll={{
        threshold: { x: 0.08, y: 0.1 },
        acceleration: 6,
        layoutShiftCompensation: false,
      }}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <div
        ref={boardRef}
        data-board
        className="flex h-full gap-2.5 overflow-x-auto pb-1 max-lg:snap-x"
      >
        {TRACKER_STATUSES.map((status, index) => (
          <Column
            key={status}
            status={status}
            index={index}
            dragging={active !== undefined && active.status !== status}
            items={columns.get(status) ?? []}
            onOpen={onOpen}
            onMove={moveWithFlight}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {active && (
          <div
            ref={overlayRef}
            className="animate-lift w-72 rounded-xl bg-overlay p-3.5 shadow-[0_0_0_1px_rgb(255_75_50/0.6),0_30px_60px_-20px_rgb(0_0_0/0.9),0_0_40px_-10px_rgb(255_75_50/0.35)]"
          >
            <div className="flex items-center gap-3">
              <CompanyAvatar name={active.companyName} />
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold">{active.title}</p>
                <p className="truncate text-[13px] text-muted">{active.companyName}</p>
              </div>
            </div>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
