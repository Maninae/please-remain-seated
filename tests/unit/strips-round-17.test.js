/**
 * Round-17 unit guards for the compare strip chart. Each test fails if its feature is removed.
 *
 *   - R13-m1: the 2% cap bracket is symmetric. A median a few seconds ABOVE the cap raises the
 *     cap a rung (the row stays on scale); a median clearly above the cap stays off scale.
 *     Fixture: the medians of a real 100-run a320 board compare (seed r16m1-a320-1280), where
 *     rotating-zone sits 11 s above the 26:00 cap on a 13-minute band (2% = 15.6 s).
 *   - R13-m2: the policy no longer carries per-row dot-count maps.
 *   - R13-M2: an off-scale row with on-scale runs gets a continuation chevron at the cap edge,
 *     drawn after that row's dots; a row entirely past the cap gets none.
 *   - R13-M1: the finding sentence wraps at desktop widths when it exceeds the frame.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStripsAxisPolicy } from '../../js/render/strips-axis-policy.js';
import { renderStrips, computeStripsChartGeometry } from '../../js/render/charts-strips.js';

// [id, family, median seconds] from the live a320 compare named above.
const A320_LIVE_MEDIANS = [
  ['reverse-pyramid', 'textbook', 828],
  ['steffen', 'textbook', 905],
  ['steffen-modified', 'textbook', 1027],
  ['wilma', 'textbook', 1068],
  ['open-seating', 'textbook', 1256],
  ['random', 'textbook', 1414],
  ['rotating-zone', 'textbook', 1571],
  ['back-to-front', 'textbook', 1577],
  ['front-to-back', 'textbook', 2411],
  ['lufthansa', 'airline', 1248],
  ['ana', 'airline', 1288],
  ['united', 'airline', 1314],
  ['frontier', 'airline', 1389],
  ['british-airways', 'airline', 1407],
  ['american', 'airline', 1407],
  ['southwest', 'airline', 1416],
  ['delta', 'airline', 1416],
  ['easyjet', 'airline', 1424],
  ['ryanair', 'airline', 1427],
  ['jetblue', 'airline', 1437],
  ['air-canada', 'airline', 1442],
  ['alaska', 'airline', 1444],
  ['hawaiian', 'airline', 1450],
];
const A320_BASE_CAP_SECONDS = 26 * 60;

function a320RowsWithOverrides(overrides = {}) {
  return A320_LIVE_MEDIANS.map(([id, family, median]) => ({
    id, family, values: [overrides[id] ?? median],
  }));
}

test('R13-m1: a median just above the cap raises the cap a rung and stays on scale', () => {
  const policy = computeStripsAxisPolicy(a320RowsWithOverrides(), { preset: 'a320' });
  assert.equal(policy.capSeconds, 27 * 60,
    'rotating-zone at cap + 11 s (inside the 2% bracket) must lift the 26:00 cap to 27:00');
  assert.equal(policy.capStepInfo.raisedForOffScaleCap, true);
  assert.deepEqual([...policy.rowsOffScale], ['front-to-back']);
  const band = policy.capSeconds - policy.floorSeconds;
  for (const [id, , median] of A320_LIVE_MEDIANS) {
    if (policy.rowsOffScale.has(id)) continue;
    assert.ok(median < policy.capSeconds - band * 0.02,
      `${id} at ${median} s must clear the top-of-axis bracket under cap ${policy.capSeconds} s`);
  }
});

test('R13-m1: a median clearly above the cap (outside the 2% bracket) stays off scale', () => {
  // +25 s and +30 s over a 26:00 cap on a 780 s band: both past the 15.6 s bracket, and three
  // off-scale rows do not exceed the three-row limit, so the cap must not move.
  const policy = computeStripsAxisPolicy(
    a320RowsWithOverrides({ 'rotating-zone': 1585, 'back-to-front': 1590 }),
    { preset: 'a320' },
  );
  assert.equal(policy.capSeconds, A320_BASE_CAP_SECONDS);
  assert.deepEqual([...policy.rowsOffScale].sort(),
    ['back-to-front', 'front-to-back', 'rotating-zone']);
});

test('R13-m2: the policy exposes no per-row dot-count maps', () => {
  const policy = computeStripsAxisPolicy(a320RowsWithOverrides(), { preset: 'a320' });
  assert.equal('belowFloorDotCounts' in policy, false);
  assert.equal('aboveCapDotCounts' in policy, false);
});

// -------- minimal SVG DOM stub (same shape as tests/unit/charts.test.js) --------

function makeStub(tag = 'svg') {
  const node = {
    tagName: tag,
    nodeName: tag,
    children: [],
    parentNode: null,
    attrs: {},
    textContent: '',
    ownerDocument: null,
    setAttribute(key, value) { this.attrs[key] = String(value); },
    getAttribute(key) { return key in this.attrs ? this.attrs[key] : null; },
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) { this.children.splice(i, 1); child.parentNode = null; }
      return child;
    },
    get firstChild() { return this.children[0] || null; },
    replaceChildren(...next) { this.children.length = 0; for (const c of next) this.appendChild(c); },
  };
  node.ownerDocument = { createElementNS(_ns, elTag) { return makeStub(elTag); } };
  return node;
}

function spread(low, high, count) {
  return Array.from({ length: count }, (_, k) => low + ((high - low) * k) / (count - 1));
}

test('R13-M2: an off-scale row with on-scale runs draws a continuation chevron after its dots', () => {
  const svg = makeStub('svg');
  const width = 800;
  const series = [
    { id: 'fast', label: 'fast', values: spread(100, 300, 20) },
    { id: 'censored', label: 'censored', values: spread(500, 900, 20) }, // p10 540 < cap 600
    { id: 'gone', label: 'gone', values: spread(800, 1000, 20) },        // p10 820 > cap 600
  ];
  const axisPolicy = {
    floorSeconds: 0, capSeconds: 600, rowsOffScale: new Set(['censored', 'gone']),
  };
  renderStrips(svg, series, { width, axisPolicy });

  const chevrons = svg.children.filter((c) => c.getAttribute('data-off-scale-continuation') != null);
  assert.deepEqual(chevrons.map((c) => c.getAttribute('data-off-scale-continuation')), ['censored'],
    'only the off-scale row with on-scale runs gets a chevron');

  const { chartX1 } = computeStripsChartGeometry(width, { hasOffScaleRows: true });
  const tipX = Number(chevrons[0].getAttribute('d').split(' ')[4]);
  assert.ok(Math.abs(tipX - (chartX1 + 1)) < 1e-9, `chevron tip ${tipX} must sit at chartX1 + 1 (${chartX1 + 1})`);

  // Z-order: every dot drawn before the chevron, so runs piled at the cap cannot cover it.
  const chevronIndex = svg.children.indexOf(chevrons[0]);
  const lastCircleIndex = svg.children.reduce((last, c, i) => (c.tagName === 'circle' ? i : last), -1);
  const censoredLabel = svg.children.find((c) => c.getAttribute('data-row-off-scale') === 'censored');
  const censoredStart = svg.children.indexOf(censoredLabel);
  const censoredDots = svg.children
    .map((c, i) => ({ c, i }))
    .filter(({ c, i }) => c.tagName === 'circle' && i > censoredStart && i < chevronIndex);
  assert.ok(censoredDots.length > 0, 'the censored row draws its in-window dots before the chevron');
  assert.ok(lastCircleIndex < chevronIndex, 'no dot is painted after (on top of) the chevron');
});

test('R13-M1: a desktop-width title that exceeds the frame wraps; a short one does not', () => {
  const longTitle = 'Southwest (2026 assigned seats) boards fastest at 17:38; '
    + 'Back to front, in zones still wins on paper at 17:38.';
  const series = [{ id: 'a', label: 'a', values: [600, 700, 800] }];
  const titleLines = (svg) => svg.children.filter((c) => c.getAttribute('data-strips-title-line') != null);

  const wrapped = makeStub('svg');
  renderStrips(wrapped, series, { width: 630, title: longTitle });
  const lines = titleLines(wrapped);
  assert.ok(lines.length >= 2, `a ${longTitle.length}-char title must wrap at 630 px, got ${lines.length} line(s)`);
  assert.equal(lines.map((l) => l.textContent).join(' '), longTitle, 'wrapping must not drop words');

  const single = makeStub('svg');
  renderStrips(single, series, { width: 630, title: 'Steffen boards fastest at 13:57.' });
  assert.equal(titleLines(single).length, 1);
});
