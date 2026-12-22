/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFile } from "node:fs/promises";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import { NewestVersionsReader } from "./updates/newest-versions.reader.ts";
import { OutsidePackage } from "./updates/outside-package.ts";
import { OutsidePinsReader } from "./updates/outside-pins.reader.ts";

export class OutsidePackagesCommand {
  public static readonly HOLDS: ReadonlyMap<string, string> = new Map([
    ["electron", "Noldova Desktop asks for exactly this version"],
    ["tslib", "Noldova Code Editor's packages ask for exactly this version"],
    ["typescript", "Angular's compiler allows no newer one"],
    ["vite", "Angular's build package asks for exactly this version"]
  ]);

  private static readonly USAGE: string = "Usage: npm run outside-packages -- [<file for the list>]\n";
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly NONE: string = "No outside package is behind.\n";
  private static readonly HEADER: string = "| Package | Ours | Newest |\n|---|---|---|\n";
  private static readonly HELD_HEADER: string = "| Package | Ours | Newest | Why it waits |\n|---|---|---|---|\n";

  private readonly output: Writable;
  private readonly pins: OutsidePinsReader;
  private readonly newest: NewestVersionsReader;
  private readonly holds: ReadonlyMap<string, string>;

  public constructor(output: Writable, pins: OutsidePinsReader, newest: NewestVersionsReader = new NewestVersionsReader(),
    holds: ReadonlyMap<string, string> = OutsidePackagesCommand.HOLDS) {
    this.output = output;
    this.pins = pins;
    this.newest = newest;
    this.holds = holds;
  }

  public async runAsync(args: readonly string[]): Promise<number> {
    const [file, ...rest] = args;
    if (rest.length > 0) {
      this.output.write(OutsidePackagesCommand.USAGE);
      return OutsidePackagesCommand.USAGE_EXIT_CODE;
    }
    const behind = (await this.readAsync()).filter(t => t.isBehind);
    const moving = behind.filter(t => Object.isNull(t.hold));
    const held = behind.filter(t => !Object.isNull(t.hold));
    const list = (moving.length === 0 ? OutsidePackagesCommand.NONE : `${OutsidePackagesCommand.HEADER}${OutsidePackagesCommand.toRows(moving)}`)
      + (held.length === 0 ? "" : `\nHeld back:\n\n${OutsidePackagesCommand.HELD_HEADER}${OutsidePackagesCommand.toRows(held)}`);
    this.output.write(list);
    if (!Object.isUndefined(file) && moving.length > 0)
      await writeFile(file, list);
    return 0;
  }

  private static toRows(packages: readonly OutsidePackage[]): string {
    return packages.map(t => `${t.toRow()}\n`).join("");
  }

  private async readAsync(): Promise<readonly OutsidePackage[]> {
    const packages = await this.pins.readPackagesAsync();
    const programs = await this.pins.readProgramsAsync();
    const [grok, cursor, ...versions] = await Promise.all([this.newest.readGrokAsync(), this.newest.readCursorAsync(),
      ...[...packages.keys()].map(t => this.newest.readPackageAsync(t))]);
    const newest = new Map([...[...packages.keys()].map((t, i): [string, string] => [t, versions[i] ?? ""]),
      [OutsidePinsReader.GROK, grok], [OutsidePinsReader.CURSOR, cursor]]);
    return [...packages, ...programs].map(([name, pinned]) => new OutsidePackage(name, pinned, newest.get(name) ?? pinned, this.holds.get(name) ?? null));
  }
}

if (import.meta.main)
  process.exitCode = await new OutsidePackagesCommand(process.stdout, new OutsidePinsReader(process.cwd())).runAsync(process.argv.slice(2));
