/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import "@noldova/context.core";

import { ProcessException } from "../processes/process.exception.ts";
import { JsonFields } from "../totals/json-fields.ts";

export class OutsidePinsReader {
  public static readonly GROK: string = "Grok";
  public static readonly CURSOR: string = "Cursor";
  public static readonly RESOURCES: string = "src/noldova.teamrun.providers/src/resources.ts";

  private static readonly MANIFEST: string = "package.json";
  private static readonly ROOTS: readonly string[] = ["", "src", "app"];
  private static readonly WORKSPACES: readonly string[] = ["src", "app/src"];
  private static readonly FIELDS: readonly string[] = ["dependencies", "devDependencies", "optionalDependencies"];
  private static readonly OWN: string = "@noldova/";
  private static readonly PROGRAMS: ReadonlyMap<string, RegExp> = new Map([
    [OutsidePinsReader.GROK, /\bgrokVersion: string = "([^"]+)"/u],
    [OutsidePinsReader.CURSOR, /\bcursorVersion: string = "([^"]+)"/u]
  ]);

  private readonly root: string;

  public constructor(root: string) {
    this.root = root;
  }

  public async readPackagesAsync(): Promise<ReadonlyMap<string, string>> {
    const pins = new Map<string, string>();
    for (const folder of await this.listFoldersAsync()) {
      const file = path.posix.join(folder, OutsidePinsReader.MANIFEST);
      const manifest = JsonFields.parse(await readFile(path.join(this.root, file), "utf8"), file);
      for (const [name, version] of OutsidePinsReader.FIELDS.flatMap(t => Object.entries(JsonFields.record(manifest.field(t)))))
        if (Object.isString(version) && !name.startsWith(OutsidePinsReader.OWN))
          pins.set(name, version);
    }
    return new Map([...pins].sort(([left], [right]) => left < right ? -1 : 1));
  }

  public async readProgramsAsync(): Promise<ReadonlyMap<string, string>> {
    const text = await readFile(path.join(this.root, OutsidePinsReader.RESOURCES), "utf8");
    return new Map([...OutsidePinsReader.PROGRAMS].map(([name, pattern]) => {
      const version = pattern.exec(text)?.[1];
      if (Object.isUndefined(version))
        throw new ProcessException(`${OutsidePinsReader.RESOURCES} names no version of ${name}.`);
      return [name, version];
    }));
  }

  private async listFoldersAsync(): Promise<readonly string[]> {
    const folders: string[] = [...OutsidePinsReader.ROOTS];
    for (const parent of OutsidePinsReader.WORKSPACES)
      for (const entry of await readdir(path.join(this.root, parent), { withFileTypes: true }))
        if (entry.isDirectory() && (await readdir(path.join(this.root, parent, entry.name))).includes(OutsidePinsReader.MANIFEST))
          folders.push(path.posix.join(parent, entry.name));
    return folders;
  }
}
