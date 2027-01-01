/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdir } from "node:fs/promises";

import { PackageException } from "./package.exception.ts";

export class SpeechFiles {
  private static readonly SPEECH: RegExp = /(?:^|[\\/])[^\\/]*(?:sherpa-onnx|onnxruntime)[^\\/]*$|\.onnx$/iu;
  private static readonly LISTED: number = 5;

  public static async requireNoneAsync(folder: string): Promise<void> {
    const found = (await readdir(folder, { recursive: true })).filter(t => SpeechFiles.SPEECH.test(t)).sort();
    if (found.length > 0)
      throw new PackageException(`Speech is switched off, so the app holds no speech library and no model, but ${folder} holds ${found.length} of their files, such as ${found.slice(0, SpeechFiles.LISTED).join(", ")}.`);
  }
}
