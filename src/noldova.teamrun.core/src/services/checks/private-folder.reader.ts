/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { lstat, readFile, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve, sep } from "node:path";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

import { PrivateListState } from "../../enums/private-list-state.js";
import { PrivateFolderList } from "../../models/private-folder-list.js";
import { Resources } from "../../resources.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";
import { FileWithin } from "../projects/file-within.js";

export class PrivateFolderReader {
  public readonly file: string;
  private readonly platform: string;

  public constructor(dataDirectory: string, platform: string = process.platform) {
    this.file = join(dirname(dirname(dirname(dataDirectory))), Resources.privateFoldersFile);
    this.platform = platform;
  }

  public async readAsync(): Promise<PrivateFolderList> {
    try {
      await lstat(this.file);
    }
    catch (error) {
      return new PrivateFolderList(FileSystemErrors.isMissing(error) ? PrivateListState.Missing : PrivateListState.Unreadable);
    }
    try {
      const reader = JsonReader.parse(await readFile(this.file, Resources.utf8Encoding));
      const folders = reader.readStringArray(Resources.foldersField);
      return reader.readInteger(Resources.privateFoldersVersionField) === Resources.privateFoldersVersion && folders.every(PrivateFolderReader.isFolderPath)
        ? new PrivateFolderList(PrivateListState.Read, folders) : new PrivateFolderList(PrivateListState.Unreadable);
    }
    catch {
      return new PrivateFolderList(PrivateListState.Unreadable);
    }
  }

  public async isPrivateAsync(folder: string, list: PrivateFolderList): Promise<boolean> {
    if (list.state === PrivateListState.Unreadable)
      return true;
    if (list.folders.length === 0)
      return false;
    try {
      const places = await this.placesOfAsync(folder);
      const listed = (await Promise.all(list.folders.map(t => this.placesOfAsync(t)))).flat();
      return listed.some(t => places.some(u => FileWithin.isInside(t, u) || FileWithin.isInside(u, t)));
    }
    catch {
      return true;
    }
  }

  private async placesOfAsync(path: string): Promise<readonly string[]> {
    return [this.keyOf(resolve(path)), this.keyOf(await PrivateFolderReader.realAsync(resolve(path)))];
  }

  private keyOf(path: string): string {
    const isOneCase = this.platform === Resources.windowsPlatform || this.platform === Resources.macPlatform;
    return (isOneCase ? path.toLowerCase() : path).normalize(Resources.privateFoldersUnicodeForm);
  }

  private static isFolderPath(path: string): boolean {
    return isAbsolute(path) && !path.endsWith(sep) && !path.endsWith(Resources.checkpointPathSeparator);
  }

  private static async realAsync(path: string): Promise<string> {
    const missing: string[] = [];
    let current = path;
    while (dirname(current) !== current) {
      try {
        return join(await realpath(current), ...missing);
      }
      catch (error) {
        if (!FileSystemErrors.isMissing(error))
          throw error;
        missing.unshift(basename(current));
        current = dirname(current);
      }
    }
    return path;
  }
}
