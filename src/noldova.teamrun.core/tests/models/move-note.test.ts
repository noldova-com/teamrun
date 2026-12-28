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
  public saysOnceTheTurnStartedWhichSessionGoesOnAndTellsAHandoverOnlyWhenANewOneWasSentIt(): void {
    const handovers = [new HandoverNote("The chat", ["Message 1"], null), new HandoverNote("The chat", ["Message 1"], "Codex reads the rest"), null];
    const told = (session: string, isResumed: boolean): string => handovers
      .map(t => JSON.stringify(new MoveNote("moved", session, null, null).startedJson(isResumed, t))).join("|");
    const carried = '"handover":"The chat","carried":["Message 1"]';
    const said = (session: string, alone: string): string => [`${JSON.stringify(session)},${carried}`,
      `${JSON.stringify(session)},${carried},"reads":"Codex reads the rest"`, JSON.stringify(alone)].map(t => `{"source":"sustain","session":${t}}`).join("|");

    for (const planned of [Resources.sustainSessionKept, Resources.sustainSessionResumed]) {
      const plain = `{"source":"sustain","session":${JSON.stringify(planned)}}`;
      Assert.areEqual([plain, plain, plain].join("|"), told(planned, true));
      Assert.areEqual(said(Resources.sustainSessionLost, "Its session couldn't go on there, so a new one started."), told(planned, false));
    }
    Assert.areEqual(said(Resources.sustainSessionNew, "A new session started there."), told(Resources.sustainSessionNew, false));
    Assert.areEqual(said(Resources.sustainSessionHeld, "A new session started there, since the earlier one was still running a task."),
      told(Resources.sustainSessionHeld, false));
  }
}
