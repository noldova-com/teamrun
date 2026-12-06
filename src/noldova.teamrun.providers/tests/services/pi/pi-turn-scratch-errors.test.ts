/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs, { mkdirSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { mock } from "node:test";

import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DeltaStream, PiTurn, Resources } from "@noldova/teamrun.providers";

import { CodedError } from "../../fixtures/coded-error.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class PiTurnScratchErrorsTests {
  @TestMethod
  public async refusesAFileToolInTheScratchFolderWhenTheScratchCheckFailsAndNotesTheFailure(): Promise<void> {
    using folder = new TemporaryDirectory();
    const scratch = folder.resolve("scratch");
    mkdirSync(scratch);
    const listener = new RecordingTurnListener();
    const replies: JsonObject[] = [];
    const turn = new PiTurn(listener, new DeltaStream(listener, 1000), message => replies.push(message), [], scratch);
    const read = mock.method(fs, "lstatSync", (): never => {
      throw new CodedError("The disk failed.", "EIO");
    });
    syncBuiltinESMExports();
    try {
      void turn.handle(JsonReader.fromValue({ type: "extension_ui_request", id: "w1", method: "confirm", title: Resources.piApprovalTitle,
        message: JSON.stringify({ toolName: "write", input: { path: join(scratch, "probe.js"), content: "x" } }) }));
      await Wait.until(() => replies.length === 1 && listener.texts.length === 1, "Pi did not get an answer, or the chat no note.");
    }
    finally {
      read.mock.restore();
      syncBuiltinESMExports();
    }

    Assert.areEqual("w1:false", replies.map(t => `${String(t["id"])}:${String(t["confirmed"])}`).join(","));
    Assert.areEqual(0, listener.asks.length);
    Assert.areEqual(Resources.formatPiEventFailed("extension_ui_request", "The disk failed."), listener.texts.join("|"));
  }
}
