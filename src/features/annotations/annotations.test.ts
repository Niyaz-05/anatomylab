// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { TextBlock } from '@/stores/annotations';
import type { CameraPose } from '@/stores/camera';
import { INK_COLOURS } from '@/stores/tools';
import { shownPlace } from './boxes';
import { pathOf } from './ink';
import { CARD_WIDTH, isSameView, placeLabel } from './labelPlace';
import { isEmptyText, offeredColour, plainText, readBlocks, writeBlocks } from './richText';

const written = (html: string): TextBlock[] => {
  const root = document.createElement('div');
  root.innerHTML = html;
  return readBlocks(root);
};

describe('the text of a text box', () => {
  it('is read as lines with their marks', () => {
    expect(
      written(
        '<h3>Femur</h3><p>The <b>longest</b> bone, <i><u>also</u></i> the strongest.</p>' +
          '<ol><li>Head</li><li>Neck</li></ol><ul><li>Shaft</li></ul>',
      ),
    ).toEqual([
      { kind: 'heading', runs: [{ text: 'Femur' }] },
      {
        kind: 'plain',
        runs: [
          { text: 'The ' },
          { text: 'longest', bold: true },
          { text: ' bone, ' },
          { text: 'also', italic: true, underline: true },
          { text: ' the strongest.' },
        ],
      },
      { kind: 'numbered', runs: [{ text: 'Head' }] },
      { kind: 'numbered', runs: [{ text: 'Neck' }] },
      { kind: 'dotted', runs: [{ text: 'Shaft' }] },
    ]);
  });

  it('reads the bare first line and the line breaks of the browsers', () => {
    expect(written('one<div>two</div><div><br></div><div>three<br>four</div>')).toEqual([
      { kind: 'plain', runs: [{ text: 'one' }] },
      { kind: 'plain', runs: [{ text: 'two' }] },
      { kind: 'plain', runs: [] },
      { kind: 'plain', runs: [{ text: 'three' }] },
      { kind: 'plain', runs: [{ text: 'four' }] },
    ]);
    expect(written('')).toEqual([]);
    expect(written('<p><br></p>')).toEqual([]);
  });

  it('keeps nothing of a page that was pasted in but its words and the known marks', () => {
    const blocks = written(
      '<p style="font-size:90px" onclick="alert(1)">a<img src="https://example.test/x.png">' +
        '<script>alert(1)</script><a href="https://example.test">b</a>' +
        '<span style="color: rgb(1, 2, 3)">c</span></p>',
    );
    expect(blocks).toEqual([{ kind: 'plain', runs: [{ text: 'abc' }] }]);
  });

  it('keeps a colour the tool offers', () => {
    const [violet] = INK_COLOURS;
    expect(offeredColour('rgb(176, 107, 255)')).toBe(violet.value);
    expect(offeredColour('#123456')).toBeUndefined();
    expect(written(`<p><font color="${violet.value}">x</font></p>`)).toEqual([
      { kind: 'plain', runs: [{ text: 'x', colour: violet.value }] },
    ]);
  });

  it('comes back the same when it is written and read again', () => {
    const blocks: TextBlock[] = [
      { kind: 'subheading', runs: [{ text: 'Notes', underline: true }] },
      { kind: 'plain', runs: [] },
      { kind: 'dotted', runs: [{ text: 'a', bold: true, colour: INK_COLOURS[2].value }] },
      { kind: 'dotted', runs: [{ text: 'b <b>not a tag</b>' }] },
      { kind: 'numbered', runs: [{ text: 'c', italic: true }] },
    ];
    const root = document.createElement('div');
    writeBlocks(root, blocks);
    expect(root.querySelectorAll('ul, ol')).toHaveLength(2);
    expect(readBlocks(root)).toEqual(blocks);
    expect(plainText(blocks)).toBe('Notes a b <b>not a tag</b> c');
    expect(isEmptyText(blocks)).toBe(false);
    expect(isEmptyText([{ kind: 'plain', runs: [{ text: '  ' }] }])).toBe(true);
  });
});

describe('the place of a label (ADD-90)', () => {
  const view = { free: 1000, height: 800 };

  it('puts the card beside the point and above it, on the side that was chosen', () => {
    const left = placeLabel({ x: 500, y: 400 }, 'left', view, 50);
    expect(left).toMatchObject({ x: 500 - 110 - CARD_WIDTH, y: 270 });
    // The line leaves the edge that looks at the point, level first, and ends on it.
    expect(left.line[0][0]).toBe(500 - 110);
    expect(left.line[1][1]).toBe(left.line[0][1]);
    expect(left.line[2]).toEqual([500, 400]);
    const right = placeLabel({ x: 500, y: 400 }, 'right', view, 50);
    expect(right.x).toBe(650);
    expect(right.line[0][0]).toBe(650);
    expect(right.line[1][0]).toBeLessThan(650);
  });

  it('stays inside the view', () => {
    expect(placeLabel({ x: 60, y: 60 }, 'left', view, 50)).toMatchObject({ x: 12, y: 50 });
    expect(placeLabel({ x: 990, y: 60 }, 'right', view, 50).x).toBe(1000 - CARD_WIDTH - 12);
  });

  it('knows the view it was made in again, and no other', () => {
    const pose: CameraPose = { position: [0, 1, 3], target: [0, 1, 0] };
    expect(isSameView(pose, { position: [0.001, 1, 3], target: [0, 1, 0] })).toBe(true);
    expect(isSameView(pose, { position: [0.1, 1, 3], target: [0, 1, 0] })).toBe(false);
  });
});

describe('a drawn line', () => {
  it('runs smoothly through its places, and a single place is a dot', () => {
    expect(pathOf([])).toBe('');
    expect(pathOf([[1, 2]])).toBe('M1 2l0 0');
    expect(
      pathOf([
        [0, 0],
        [2, 0],
        [2, 2],
      ]),
    ).toBe('M0 0Q2 0 2 1L2 2');
  });
});

describe('the place of a box', () => {
  const place = { x: 70, y: 110, width: 260, height: 170 };

  it('is counted from the middle of the window', () => {
    expect(shownPlace(place, { free: 900, height: 700, middle: 480 })).toEqual({
      left: 550,
      top: 110,
      width: 260,
      height: 170,
    });
  });

  it('is brought back into a smaller window', () => {
    const shown = shownPlace(place, { free: 360, height: 300, middle: 180 });
    expect(shown.left + shown.width).toBeLessThanOrEqual(352);
    expect(shown.top + shown.height).toBeLessThanOrEqual(292);
  });
});
