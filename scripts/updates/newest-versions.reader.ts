/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ProcessException } from "../processes/process.exception.ts";
import { JsonFields } from "../totals/json-fields.ts";

export class NewestVersionsReader {
  private static readonly REGISTRY: string = "https://registry.npmjs.org/";
  private static readonly GROK: string = "https://x.ai/cli/stable";
  private static readonly CURSOR: string = "https://cursor.com/install";
  private static readonly PACKAGE_VERSION: RegExp = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u;
  private static readonly GROK_VERSION: RegExp = /^(\d+\.\d+\.\d+)\s*$/u;
  private static readonly CURSOR_VERSION: RegExp = /downloads\.cursor\.com\/lab\/(\d{4}\.\d{1,2}\.\d{1,2}-[0-9a-f]+)\//u;
  private static readonly TIMEOUT: number = 60_000;

  private readonly registry: string;
  private readonly grok: string;
  private readonly cursor: string;

  public constructor(registry: string = NewestVersionsReader.REGISTRY, grok: string = NewestVersionsReader.GROK, cursor: string = NewestVersionsReader.CURSOR) {
    this.registry = registry;
    this.grok = grok;
    this.cursor = cursor;
  }

  public async readPackageAsync(name: string): Promise<string> {
    const address = `${this.registry}${name}/latest`;
    const version = JsonFields.parse(await NewestVersionsReader.readAsync(address), address).text("version");
    if (!NewestVersionsReader.PACKAGE_VERSION.test(version))
      throw new ProcessException(`${address} names no version.`);
    return version;
  }

  public readGrokAsync(): Promise<string> {
    return NewestVersionsReader.findAsync(this.grok, NewestVersionsReader.GROK_VERSION);
  }

  public readCursorAsync(): Promise<string> {
    return NewestVersionsReader.findAsync(this.cursor, NewestVersionsReader.CURSOR_VERSION);
  }

  private static async findAsync(address: string, pattern: RegExp): Promise<string> {
    const version = pattern.exec(await NewestVersionsReader.readAsync(address))?.[1];
    if (Object.isUndefined(version))
      throw new ProcessException(`${address} names no version.`);
    return version;
  }

  private static async readAsync(address: string): Promise<string> {
    const answer = await fetch(address, { signal: AbortSignal.timeout(NewestVersionsReader.TIMEOUT) });
    if (!answer.ok)
      throw new ProcessException(`${address} answered ${answer.status}.`);
    return answer.text();
  }
}
