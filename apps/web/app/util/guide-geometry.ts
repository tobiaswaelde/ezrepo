/** Position and size in pixels of the visible browser area. */
export interface GuideRect {
  height: number;
  left: number;
  top: number;
  width: number;
}

/** Size in pixels. */
export interface GuideSize {
  height: number;
  width: number;
}

/** Space between the highlighted area and its element. */
export const guideTargetPadding = 6;

/** Space between the bubble and both the highlighted area and the edge of the browser area. */
export const guideBubbleGap = 12;

/** Below this width, the bubble is a sheet at the edge of the screen. */
export const guideSheetBreakpoint = 640;

/** Limit a number to a range. The lower limit wins when the range is empty. */
function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(value, maximum));
}

/**
 * Add the padding to an element and cut off what is outside the browser area.
 *
 * @param rect - Position of the element.
 * @param viewport - Size of the browser area.
 * @returns The highlighted area.
 */
export function getHighlight(rect: GuideRect, viewport: GuideSize): GuideRect {
  const left = clamp(rect.left - guideTargetPadding, 0, viewport.width);
  const top = clamp(rect.top - guideTargetPadding, 0, viewport.height);
  const right = clamp(rect.left + rect.width + guideTargetPadding, left, viewport.width);
  const bottom = clamp(rect.top + rect.height + guideTargetPadding, top, viewport.height);
  return { height: bottom - top, left, top, width: right - left };
}

/** Tell whether two areas share a part of the screen. */
export function overlaps(first: GuideRect, second: GuideRect): boolean {
  return (
    first.left < second.left + second.width &&
    second.left < first.left + first.width &&
    first.top < second.top + second.height &&
    second.top < first.top + first.height
  );
}

/**
 * Place the bubble below, above, or beside the highlighted area, wherever it fits completely.
 *
 * @param highlight - Highlighted area, or nothing for a bubble in the center.
 * @param bubble - Size of the bubble.
 * @param viewport - Size of the browser area.
 * @returns The upper left corner of the bubble. Without any free side, it is the lower right corner of the screen.
 */
export function placeBubble(highlight: GuideRect | undefined, bubble: GuideSize, viewport: GuideSize) {
  const maximumLeft = viewport.width - bubble.width - guideBubbleGap;
  const maximumTop = viewport.height - bubble.height - guideBubbleGap;
  if (!highlight) {
    return {
      left: Math.max((viewport.width - bubble.width) / 2, 0),
      top: Math.max((viewport.height - bubble.height) / 2, 0),
    };
  }

  const alignedLeft = clamp(highlight.left, guideBubbleGap, maximumLeft);
  const alignedTop = clamp(highlight.top, guideBubbleGap, maximumTop);
  const candidates = [
    { left: alignedLeft, top: highlight.top + highlight.height + guideBubbleGap },
    { left: alignedLeft, top: highlight.top - bubble.height - guideBubbleGap },
    { left: highlight.left + highlight.width + guideBubbleGap, top: alignedTop },
    { left: highlight.left - bubble.width - guideBubbleGap, top: alignedTop },
  ];
  return (
    candidates.find(({ left, top }) => left >= 0 && top >= 0 && left <= maximumLeft && top <= maximumTop) ?? {
      left: Math.max(maximumLeft, 0),
      top: Math.max(maximumTop, 0),
    }
  );
}

/** Calculate an area between two others for the movement from one step to the next. */
export function interpolateRect(from: GuideRect, to: GuideRect, progress: number): GuideRect {
  const eased = 1 - (1 - clamp(progress, 0, 1)) ** 3;
  const between = (start: number, end: number) => start + (end - start) * eased;
  return {
    height: between(from.height, to.height),
    left: between(from.left, to.left),
    top: between(from.top, to.top),
    width: between(from.width, to.width),
  };
}
