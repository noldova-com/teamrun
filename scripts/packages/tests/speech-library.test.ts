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
import { PassThrough } from "node:stream";
import { text } from "node:stream/consumers";
import { afterEach, beforeEach, describe, it } from "node:test";

import { TemporaryFolder } from "../../processes/temporary-folder.ts";
import { SpeechLibrary } from "../../speech-library.ts";

describe("SpeechLibrary", () => {
  const folders = new TemporaryFolder();
  let root: string;

  beforeEach(async () => {
    root = await folders.createAsync(process.platform, "teamrun-speech-library-test-");
    await mkdir(path.join(root, "lib"));
  });

  afterEach(() => folders.removeAsync(root));

  const runAsync = async (...args: readonly string[]): Promise<{ readonly code: number; readonly text: string }> => {
    const output = new PassThrough();
    const code = await new SpeechLibrary(output).runAsync(args);
    output.end();
    return { code, text: await text(output) };
  };

  it("passes native files that name no network function", async () => {
    await writeFile(path.join(root, "lib", "speech.node"), "\0malloc\0socketless\0");
    await writeFile(path.join(root, "lib", "index.js"), "\0socket\0");

    const { code, text: told } = await runAsync(root);

    assert.equal(code, 0);
    assert.match(told, /speech\.node: none\nLooked for the names of network functions in 1 native files and found 0\.\n$/u);
  });

  for (const [file, name] of [["speech.so.1", "getaddrinfo"], ["speech.dylib", "_socket"], ["speech.dll", "WS2_32.dll"]])
    it(`refuses ${String(file)} that names ${String(name)}`, async () => {
      await writeFile(path.join(root, "lib", String(file)), `\0malloc\0${String(name)}\0`);

      const { code, text: told } = await runAsync(root);

      assert.equal(code, 1);
      assert.match(told, /found 1\.\n$/u);
    });

  it("refuses a folder without native files", async () => {
    assert.equal((await runAsync(root)).code, 1);
  });

  it("shows how it is used without one folder", async () => {
    assert.equal((await runAsync()).code, 2);
    assert.equal((await runAsync(root, root)).code, 2);
  });
});
