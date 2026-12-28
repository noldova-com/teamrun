/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MoveNote, Resources } from "@noldova/teamrun.core";

@TestClass
export class MoveNoteTests {
  @TestMethod
  public keepsTheFullAccountAndItsResetTogetherAndNeitherWithoutTheOther(): void {
    const at = "2026-12-28T20:00:00.000Z";
    const notes = [new MoveNote("moved", "kept", "Monday", at), new MoveNote("moved", "kept", "Monday", null),
      new MoveNote("moved", "kept", null, at)];

    const alone = '{"source":"sustain","session":"kept"}';
    Assert.areEqual([`{"source":"sustain","session":"kept","full":"Monday","resetsAt":"${at}"}`, alone, alone].join("|"),
      notes.map(t => JSON.stringify(t.toJson())).join("|"));
    Assert.areEqual("full|resetsAt", [Resources.sustainFullField, Resources.sustainResetsAtField].join("|"));
  }
}
