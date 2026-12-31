/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AccessWidths } from "../../../src/app/models/access-widths";
import { ComposerBar } from "../../../src/app/models/composer-bar";
import { FoldWidths } from "../../../src/app/models/fold-widths";

describe("ComposerBar", () => {
  const gaugeWidths = new FoldWidths(117, 40);
  const bar = (width: number, gauge: FoldWidths | null = gaugeWidths, line: number | null = 140, cardMaxWidth: number = 880): ComposerBar =>
    new ComposerBar(width, 64, cardMaxWidth, 26, 4, 48, new AccessWidths(120, 38, 26), gauge, new FoldWidths(180, 70), 50, line);

  it("folds the line, the labels, the gauge's track, the expand glyph, the gauge, then the permissions, each where the bar stops fitting", () => {
    expect([719, 718.9, 575, 574.9, 383, 382.9, 306, 305.9, 294, 293.9, 230, 229.9, 150].map(t => bar(t).fold()))
      .toEqual([ComposerBar.unfolded, ComposerBar.lineHidden, ComposerBar.lineHidden, ComposerBar.buttonShort,
      ComposerBar.buttonShort, ComposerBar.gaugeText, ComposerBar.gaugeText, ComposerBar.accessIcon, ComposerBar.accessIcon, ComposerBar.gaugeHidden,
      ComposerBar.gaugeHidden, ComposerBar.accessInMenu, ComposerBar.accessInMenu]);
  });

  it("shortens the picker no further than its folded label when that is already narrower than a short name", () => {
    const narrow = (width: number): number => new ComposerBar(width, 16, 880, 26, 4, 48, new AccessWidths(120, 38, 26), null,
      new FoldWidths(180, 40), 50, null).fold();

    expect([172, 171.9].map(narrow)).toEqual([ComposerBar.accessIcon, ComposerBar.accessInMenu]);
  });

  it("leaves out the line, the gauge and their gaps while the chat has neither, so the picker folds first and the permissions' glyph after it", () => {
    expect([454, 453.9, 262, 261.9, 250, 249.9, 230, 229.9].map(t => bar(t, null, null).fold()))
      .toEqual([ComposerBar.unfolded,
      ComposerBar.buttonShort, ComposerBar.buttonShort, ComposerBar.accessIcon, ComposerBar.accessIcon, ComposerBar.gaugeHidden, ComposerBar.gaugeHidden,
      ComposerBar.accessInMenu]);
  });

  it("measures the room within the card's widest size", () => {
    expect([bar(2_000).fold(), bar(2_000, gaugeWidths, 140, 400).fold()]).toEqual([ComposerBar.unfolded, ComposerBar.buttonShort]);
  });

  it("has room for a word more beside the permissions' whole name only where nothing else would give way", () => {
    expect([779, 778.9, 635, 634.9, 525, 524.9, 300, 150].map(t => bar(t).hasRoomBesideAccess(60)))
      .toEqual([true, false, true, false, true, false, false, false]);
  });

  it("keeps what it measured", () => {
    const measured = bar(400);

    expect([measured.width, measured.inset, measured.cardMaxWidth, measured.cardChrome, measured.gap, measured.ends, measured.access, measured.gauge, measured.picker,
      measured.pickerMinimum, measured.line]).toEqual([400, 64, 880, 26, 4, 48, new AccessWidths(120, 38, 26), new FoldWidths(117, 40),
      new FoldWidths(180, 70), 50, 140]);
  });
});
