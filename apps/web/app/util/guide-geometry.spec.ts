import { describe, expect, it } from 'vitest';

import { getHighlight, type GuideRect, interpolateRect, overlaps, placeBubble } from './guide-geometry';

const viewport = { height: 900, width: 1440 };
const bubble = { height: 200, width: 352 };

describe('getHighlight', () => {
  it('adds the padding and stays inside the browser area', () => {
    expect(getHighlight({ height: 40, left: 100, top: 100, width: 80 }, viewport)).toEqual({
      height: 52,
      left: 94,
      top: 94,
      width: 92,
    });
    expect(getHighlight({ height: 2000, left: 0, top: -50, width: 3000 }, viewport)).toEqual({
      height: 900,
      left: 0,
      top: 0,
      width: 1440,
    });
  });

  it('has no size for an element outside the browser area', () => {
    expect(getHighlight({ height: 40, left: 10, top: 2000, width: 80 }, viewport).height).toBe(0);
  });
});

describe('placeBubble', () => {
  const free: Record<string, GuideRect> = {
    'a button in the upper right corner': { height: 32, left: 1380, top: 8, width: 60 },
    'a dialog in the center': { height: 700, left: 464, top: 100, width: 512 },
    'a sidebar': { height: 900, left: 0, top: 0, width: 256 },
    'a toolbar': { height: 50, left: 256, top: 64, width: 1184 },
    'an area on the right': { height: 900, left: 900, top: 0, width: 540 },
    'an element at the lower edge': { height: 60, left: 600, top: 840, width: 200 },
  };

  it.each(Object.entries(free))('does not cover %s and stays on the screen', (_, highlight) => {
    const position = placeBubble(highlight, bubble, viewport);
    expect(overlaps({ ...position, ...bubble }, highlight)).toBe(false);
    expect(position.left).toBeGreaterThanOrEqual(0);
    expect(position.top).toBeGreaterThanOrEqual(0);
    expect(position.left + bubble.width).toBeLessThanOrEqual(viewport.width);
    expect(position.top + bubble.height).toBeLessThanOrEqual(viewport.height);
  });

  it('uses the center without a target and the lower right corner without a free side', () => {
    expect(placeBubble(undefined, bubble, viewport)).toEqual({ left: 544, top: 350 });
    expect(placeBubble({ height: 900, left: 0, top: 0, width: 1440 }, bubble, viewport)).toEqual({
      left: 1076,
      top: 688,
    });
  });
});

describe('interpolateRect', () => {
  const from = { height: 0, left: 0, top: 0, width: 0 };
  const to = { height: 10, left: 20, top: 30, width: 40 };

  it('starts at the first and ends at the second area', () => {
    expect(interpolateRect(from, to, 0)).toEqual(from);
    expect(interpolateRect(from, to, 0.5).left).toBeCloseTo(17.5);
    expect(interpolateRect(from, to, 2)).toEqual(to);
  });
});
