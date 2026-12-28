/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SustainHandover } from "../../../src/app/models/sustain-handover";
import { SustainNote } from "../../../src/app/models/sustain-note";
import { Resources } from "../../../src/resources";

describe("SustainNote", () => {
  it("opens to what it says about the move or to its handover, and names each", () => {
    const handover = new SustainHandover(["Messages 1 to 4 whole"], null);
    const notes = [new SustainNote(0, "info", "Full"), new SustainNote(1, "info", "Moved", [], handover), new SustainNote(2, "info", "Moved", ["The same session goes on there."]),
      new SustainNote(3, "info", "Moved", ["A new session started there."], handover)];

    expect(notes.map(t => t.opens)).toEqual([false, true, true, true]);
    expect(notes.slice(1).map(t => [t.label, t.toggleOf(false), t.toggleOf(true)])).toEqual([
      [Resources.sustainHandoverLabel, Resources.sustainShowHandover, Resources.sustainHideHandover],
      ...[2, 3].map(() => [Resources.sustainMoveLabel, Resources.sustainShowMove, Resources.sustainHideMove])]);
  });
});
