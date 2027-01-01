/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

import { TemporaryFolder } from "../../processes/temporary-folder.ts";
import { PackageException } from "../package.exception.ts";
import { SpeechFiles } from "../speech-files.ts";

describe("SpeechFiles", () => {
  const folders = new TemporaryFolder();
  let root: string;

  beforeEach(async () => {
    root = await folders.createAsync(process.platform, "teamrun-speech-files-test-");
    await mkdir(path.join(root, "ws"));
    await writeFile(path.join(root, "ws", "index.js"), "");
  });

  afterEach(() => folders.removeAsync(root));

  it("passes an app without them", async () => {
    await SpeechFiles.requireNoneAsync(root);
  });

  for (const file of ["sherpa-onnx-node/package.json", "sherpa-onnx-win-x64/sherpa-onnx.node", "other/libonnxruntime.so.1", "other/onnxruntime.dll", "other/model.int8.onnx"])
    it(`refuses an app with ${file}`, async () => {
      await mkdir(path.join(root, path.dirname(file)), { recursive: true });
      await writeFile(path.join(root, file), "");

      await assert.rejects(SpeechFiles.requireNoneAsync(root), PackageException);
    });
});
