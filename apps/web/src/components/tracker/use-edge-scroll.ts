'use client';

import type { AutoScrollOptions } from '@dnd-kit/core';
import { type RefObject, useEffect, useMemo, useRef } from 'react';

/** How close to an edge the pointer must be, as a share of the scrolling area. */
const EDGE = { x: 0.08, y: 0.1 };

interface Point {
  x: number;
  y: number;
}

function edgesNear(element: Element, { x, y }: Point) {
  const box =
    element === document.scrollingElement
      ? new DOMRect(0, 0, window.innerWidth, window.innerHeight)
      : element.getBoundingClientRect();
  const roomX = element.scrollWidth - element.clientWidth;
  const roomY = element.scrollHeight - element.clientHeight;
  return {
    side:
      (element.scrollLeft > 0 && x <= box.left + box.width * EDGE.x) ||
      (element.scrollLeft < roomX && x >= box.right - box.width * EDGE.x),
    upright:
      (element.scrollTop > 0 && y <= box.top + box.height * EDGE.y) ||
      (element.scrollTop < roomY && y >= box.bottom - box.height * EDGE.y),
  };
}

/**
 * Lets a board scroll while a card is dragged, but only when the pointer is close to its edge.
 *
 * When a card crosses into another column, dnd-kit can compare the pointer with the size of the
 * old column instead of the board. The board then slides under the card, which lands in the wrong
 * column. So the pointer is checked here against where the edges really are. The page around the
 * board may scroll up and down, but never sideways.
 */
export function useEdgeScroll(boardRef: RefObject<HTMLElement | null>): AutoScrollOptions {
  const pointer = useRef<Point | null>(null);

  useEffect(() => {
    const onMouse = ({ clientX: x, clientY: y }: MouseEvent) => {
      pointer.current = { x, y };
    };
    const onTouch = ({ touches: [touch] }: TouchEvent) => {
      if (touch) pointer.current = { x: touch.clientX, y: touch.clientY };
    };
    // Capture runs before dnd-kit reads the same event, so the position is never behind.
    const options = { capture: true, passive: true };
    window.addEventListener('mousemove', onMouse, options);
    window.addEventListener('touchmove', onTouch, options);
    return () => {
      window.removeEventListener('mousemove', onMouse, options);
      window.removeEventListener('touchmove', onTouch, options);
    };
  }, []);

  return useMemo(
    () => ({
      threshold: EDGE,
      acceleration: 6,
      layoutShiftCompensation: false,
      canScroll: (element) => {
        const board = boardRef.current;
        if (!pointer.current || !board) return false;
        const { side, upright } = edgesNear(element, pointer.current);
        const aroundBoard = element !== board && element.contains(board);
        return aroundBoard ? upright && !side : side || upright;
      },
    }),
    [boardRef],
  );
}
