/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PassThrough } from "node:stream";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { VoiceEngineProgram, VoiceFolder } from "@noldova/teamrun.runtime";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class VoiceEngineProgramTests {
  @TestMethod
  public async answersEachLineWithTheFoldersLibraryAndExitsOnceItsInputEnds(): Promise<void> {
    using directory = new TemporaryDirectory();
    const { library } = new VoiceFolder(directory.path);
    mkdirSync(library, { recursive: true });
    writeFileSync(join(library, "index.js"), `module.exports = {
      OfflineRecognizer: { createAsync: async () => ({ createStream: () => ({ acceptWaveform() {} }), decodeAsync: async () => ({ text: "hello" }) }) }
    };`);
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const answered = new Promise<string>(resolve => stdout.once("data", t => resolve(String(t))));
    let exit: () => void = () => undefined;
    const exited = new Promise<void>(resolve => exit = resolve);
    new VoiceEngineProgram({ stdin, stdout, exit: () => exit() }).run(true, directory.path);

    stdin.write(`${JSON.stringify({ type: "Hear", id: "a", sound: Buffer.alloc(3_200, 1).toString("base64") })}\n${JSON.stringify({ type: "HearEnd", id: "a" })}\n`);
    const answer = await answered;
    stdin.end();
    await exited;

    Assert.isTrue(answer.includes("hello") && answer.endsWith("\n"));
  }

  @TestMethod
  public async loadingItsFileDoesNothing(): Promise<void> {
    const stdin = new PassThrough();

    await import(new URL("../services/voice/run-voice-engine.js", import.meta.resolve("@noldova/teamrun.runtime")).href);
    new VoiceEngineProgram({ stdin, stdout: new PassThrough(), exit: () => undefined }).run(false, "nowhere");

    Assert.areEqual(0, stdin.listenerCount("end"));
  }
}
