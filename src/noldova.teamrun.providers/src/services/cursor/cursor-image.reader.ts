/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { tmpdir } from "node:os";
import "@noldova/context.core";
import type { JsonObject, JsonReader } from "@noldova/context.json";
import { type ILog, ToolPaths } from "@noldova/teamrun.core";
import type { Provider } from "@noldova/teamrun.protocol";

import type { ISavedImageReader } from "../../interfaces/i-saved-image.reader.js";
import type { SavedImage } from "../../models/saved-image.js";
import { Resources } from "../../resources.js";
import { SavedImageFile } from "../saved-image-file.js";

export class CursorImageReader implements ISavedImageReader {
  private readonly temporaryDirectories: readonly string[];
  private readonly userId: number | null;
  private readonly realPathOf: (path: string, log?: ILog | null) => string | null;
  private readonly log: ILog | null;

  public constructor(temporaryDirectories: readonly string[] = CursorImageReader.temporaryDirectoriesOf(process.platform),
    userId: number | null = CursorImageReader.userIdOf(process),
    realPathOf: (path: string, log?: ILog | null) => string | null = (t, u) => SavedImageFile.realPathOf(t, u), log: ILog | null = null) {
    this.temporaryDirectories = temporaryDirectories;
    this.userId = userId;
    this.realPathOf = realPathOf;
    this.log = log;
  }

  public static temporaryDirectoriesOf(platform: string): readonly string[] {
    return platform === Resources.windowsPlatform ? [tmpdir()] : [tmpdir(), Resources.posixTemporaryDirectory];
  }

  public static userIdOf(running: { readonly getuid?: () => number }): number | null {
    return Object.isUndefined(running.getuid) ? null : running.getuid();
  }

  public read(tool: JsonReader, _sessionId: string, _provider: Provider | null, workingDirectory: string): SavedImage | null {
    const path = tool.toJson()[Resources.cursorFilePathField];
    if (!SavedImageFile.isPlain(path))
      return null;
    const folders = [workingDirectory, ...this.temporaryDirectories].flatMap((t, index) => {
      const real = this.realPathOf(t);
      return Object.isNull(real) ? [] : [{ written: t, real, shared: index > 0 }];
    });
    const holder = folders.flatMap(t => [t.written, t.real]).find(t => SavedImageFile.isInside(t, path));
    if (Object.isUndefined(holder) || Object.isNull(new ToolPaths([holder]).reach(path)))
      return null;
    const allowed = (realPath: string, owner: number): boolean => folders.some(t => SavedImageFile.isInside(t.real, realPath)
      && (!t.shared || Object.isNull(this.userId) || owner === this.userId));
    const target = this.realPathOf(path, this.log);
    return Object.isNull(target) ? null : SavedImageFile.read(path, target, allowed, this.log);
  }

  public failureOf(_tool: JsonReader): JsonObject | null {
    return null;
  }
}
