/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { statSync } from "node:fs";
import { lstat, readFile, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve, sep } from "node:path";

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";

import { PrivateListState } from "../../enums/private-list-state.js";
import { FreedFolder } from "../../models/freed-folder.js";
import { JsonObjects } from "../../models/json-objects.js";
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

  public mark(): string {
    try {
      const { ino, size, mtimeNs, ctimeNs } = statSync(this.file, { bigint: true });
      return [ino, size, mtimeNs, ctimeNs].join();
    }
    catch {
      return String.empty;
    }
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
        ? new PrivateFolderList(PrivateListState.Read, folders, PrivateFolderReader.freedOf(reader.toJson()), reader.toJson())
        : new PrivateFolderList(PrivateListState.Unreadable);
    }
    catch {
      return new PrivateFolderList(PrivateListState.Unreadable);
    }
  }

  public async isPrivateAsync(folder: string, list: PrivateFolderList): Promise<boolean> {
    if (list.state === PrivateListState.Unreadable)
      return true;
    try {
      return (await Promise.all(list.folders.map(async t => await this.holdsAsync(t, folder) || await this.holdsAsync(folder, t)))).includes(true);
    }
    catch {
      return true;
    }
  }

  public async holdsAsync(outer: string, inner: string): Promise<boolean> {
    const places = await this.placesOfAsync(inner);
    return (await this.placesOfAsync(outer)).some(t => places.some(u => FileWithin.isInside(t, u)));
  }

  public async isSameAsync(one: string, other: string): Promise<boolean> {
    const places = await this.placesOfAsync(other);
    return (await this.placesOfAsync(one)).some(t => places.includes(t));
  }

  public static async realAsync(path: string): Promise<string> {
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

  public static async withPlacesAsync(folders: readonly string[]): Promise<readonly string[]> {
    return (await Promise.all(folders.map(async t => [resolve(t), await PrivateFolderReader.realAsync(resolve(t))]))).flat();
  }

  public static async followsAsync(folders: readonly string[]): Promise<boolean> {
    try {
      await Promise.all(folders.map(PrivateFolderReader.realAsync));
      return true;
    }
    catch {
      return false;
    }
  }

  public static isFolderPath(path: string): boolean {
    return isAbsolute(path) && !path.endsWith(sep) && !path.endsWith(Resources.checkpointPathSeparator);
  }

  private async placesOfAsync(path: string): Promise<readonly string[]> {
    return [this.keyOf(resolve(path)), this.keyOf(await PrivateFolderReader.realAsync(resolve(path)))];
  }

  private keyOf(path: string): string {
    const isOneCase = this.platform === Resources.windowsPlatform || this.platform === Resources.macPlatform;
    return (isOneCase ? path.toLowerCase() : path).normalize(Resources.privateFoldersUnicodeForm);
  }

  private static freedOf(fields: JsonObject): readonly FreedFolder[] {
    const freed = fields[Resources.freedField];
    return (Array.isArray(freed) ? freed : []).flatMap(t => {
      const { folder, at } = JsonObjects.is(t) ? t : {};
      return Object.isString(folder) && Object.isString(at) && PrivateFolderReader.isFolderPath(folder) ? [new FreedFolder(folder, at)] : [];
    });
  }
}
