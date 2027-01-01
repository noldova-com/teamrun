/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { VoiceFolder } from "@noldova/teamrun.runtime";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class VoiceFolderTests {
  @TestMethod
  public existsOnlyWhileEveryFileIsThere(): void {
    using directory = new TemporaryDirectory();
    const folder = new VoiceFolder(directory.path);
    const files = [join(folder.library, "package.json"), folder.voice, ...["encoder.int8.onnx", "decoder.int8.onnx", "joiner.int8.onnx", "tokens.txt"].map(t => folder.hearing(t)),
      ...["lm_flow.int8.onnx", "lm_main.int8.onnx", "encoder.onnx", "decoder.int8.onnx", "text_conditioner.onnx", "vocab.json", "token_scores.json"].map(t => folder.saying(t))];
    const before = folder.exists;
    for (const file of files) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, "");
    }
    const whole = folder.exists;
    unlinkSync(folder.saying("vocab.json"));

    Assert.areEqual("false,true,false", [before, whole, folder.exists].join());
  }
}
