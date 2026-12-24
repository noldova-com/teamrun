/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { ChatWrittenFolders, FileChangeReader, type MessageDetail } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class WrittenFolders {
  private static readonly fileChanges: FileChangeReader = new FileChangeReader();

  private readonly folders: Set<string> = new Set();

  public get all(): readonly string[] {
    return [...this.folders];
  }

  public static formatOf(details: readonly MessageDetail[]): string {
    const written = new WrittenFolders();
    for (const detail of details)
      for (const file of WrittenFolders.fileChanges.pathsIn([detail]))
        written.add(path.join(file, Resources.parentDirectory));
    return JSON.stringify(new ChatWrittenFolders(written.all).toJson());
  }

  public addStored(json: string | null, base: string): void {
    if (Object.isNull(json))
      return;
    for (const folder of ChatWrittenFolders.fromJson(JsonReader.parse(json).toJson()).folders)
      this.add(path.resolve(base, folder));
  }

  private add(folder: string): void {
    this.folders.delete(folder);
    this.folders.add(folder);
  }
}
