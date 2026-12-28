/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { HandoverNote, MoveNote, Resources } from "@noldova/teamrun.core";

@TestClass
export class MoveNoteTests {
  @TestMethod
  public keepsTheFullAccountAndItsResetTogetherAndNeitherWithoutTheOther(): void {
    const at = "2026-12-28T20:00:00.000Z";
    const notes = [new MoveNote("moved", "kept", "Monday", at), new MoveNote("moved", "kept", "Monday", null),
      new MoveNote("moved", "kept", null, at)];

    const alone = '{"source":"sustain","session":null}';
    Assert.areEqual([`{"source":"sustain","session":null,"full":"Monday","resetsAt":"${at}"}`, alone, alone].join("|"),
      notes.map(t => JSON.stringify(t.toJson())).join("|"));
    Assert.areEqual("full|resetsAt", [Resources.sustainFullField, Resources.sustainResetsAtField].join("|"));
  }

  @TestMethod
  public saysOnceTheTurnStartedWhichSessionGoesOnAndKeepsTheHandoverOnlyOfANewOne(): void {
    const handovers = [new HandoverNote("The chat", ["Message 1"], null), new HandoverNote("The chat", ["Message 1"], "Codex reads the rest"), null];
    const told = (session: string, isResumed: boolean): string => handovers
      .map(t => JSON.stringify(new MoveNote("moved", session, null, null).startedJson(isResumed, t))).join("|");
    const carried = '"handover":"The chat","carried":["Message 1"]';
    const said = (session: string): string => [carried, `${carried},"reads":"Codex reads the rest"`, ""]
      .map(t => `{${[`"source":"sustain","session":${JSON.stringify(session)}`, t].filter(u => u.length > 0).join(",")}}`).join("|");

    for (const planned of [Resources.sustainSessionKept, Resources.sustainSessionResumed]) {
      const plain = `{"source":"sustain","session":${JSON.stringify(planned)}}`;
      Assert.areEqual([plain, plain, plain].join("|"), told(planned, true));
      Assert.areEqual(said(Resources.sustainSessionLost), told(planned, false));
    }
    for (const planned of [Resources.sustainSessionNew, Resources.sustainSessionHeld])
      Assert.areEqual(said(planned), told(planned, false));
  }
}
