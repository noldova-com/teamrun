/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile, stat } from "node:fs/promises";
import path from "node:path";

import "@noldova/context.core";

import { JsonFields } from "../totals/json-fields.ts";
import { PartSpecs } from "./part-specs.ts";
import { SizedSpec } from "./sized-spec.ts";
import type { SpecPart } from "./spec-part.ts";

export class AngularSpecs {
  public static readonly TIMES_FILE: string = "angular-spec-times.json";

  private static readonly UNTIMED_SECONDS_PER_BYTE: number = 0.0001;
  private static readonly APP_BUILD_SECONDS: number = 200;

  private readonly folder: string;

  public constructor(folder: string) {
    this.folder = folder;
  }

  public async selectAsync(files: readonly string[], part: SpecPart): Promise<PartSpecs> {
    const times = JsonFields.parse(await readFile(path.join(this.folder, AngularSpecs.TIMES_FILE), "utf8"), AngularSpecs.TIMES_FILE);
    const specs: SizedSpec[] = [];
    for (const file of files)
      specs.push(new SizedSpec(file, times.has(file) ? times.number(file) : await this.estimateAsync(file)));
    const chosen = part.select(specs, AngularSpecs.APP_BUILD_SECONDS);
    const seconds = specs.filter(t => chosen.includes(t.name)).reduce((sum, t) => sum + t.size, 0);
    return new PartSpecs(chosen, seconds, chosen.filter(t => !times.has(t)));
  }

  private async estimateAsync(file: string): Promise<number> {
    return (await stat(path.join(this.folder, file))).size * AngularSpecs.UNTIMED_SECONDS_PER_BYTE;
  }
}
