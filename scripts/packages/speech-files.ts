/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdir } from "node:fs/promises";
import path from "node:path";

import { AppArchive } from "./app-archive.ts";
import { PackageException } from "./package.exception.ts";

export class SpeechFiles {
  private static readonly SPEECH: RegExp = /(?:^|[\\/])[^\\/]*(?:sherpa-onnx|onnxruntime)[^\\/]*(?:$|[\\/])|\.onnx$/iu;
  private static readonly ARCHIVE: string = "app.asar";
  private static readonly LISTED: number = 5;

  public static async requireNoneAsync(folder: string): Promise<void> {
    SpeechFiles.refuse(folder, await readdir(folder, { recursive: true }));
  }

  public static async requireNonePackagedAsync(folder: string): Promise<number> {
    const files = await readdir(folder, { recursive: true });
    const archives = files.filter(t => path.basename(t) === SpeechFiles.ARCHIVE);
    if (archives.length === 0)
      throw new PackageException(`${folder} holds no ${SpeechFiles.ARCHIVE}, so what the packaged app holds can't be checked.`);
    const packed = (await Promise.all(archives.map(t => AppArchive.listAsync(path.join(folder, t))))).flat();
    SpeechFiles.refuse(folder, [...files, ...packed]);
    return files.length + packed.length;
  }

  private static refuse(folder: string, files: readonly string[]): void {
    const found = files.filter(t => SpeechFiles.SPEECH.test(t)).sort();
    if (found.length > 0)
      throw new PackageException(`Speech is switched off, so the app holds no speech library and no model, but ${folder} holds ${found.length} of their files, such as ${found.slice(0, SpeechFiles.LISTED).join(", ")}.`);
  }
}
