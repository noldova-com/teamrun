/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { glob, readFile } from "node:fs/promises";
import path from "node:path";

import "@noldova/context.core";

import { JsonFields } from "../totals/json-fields.ts";
import { PartSpecs } from "./part-specs.ts";
import { SizedSpec } from "./sized-spec.ts";
import type { SpecPart } from "./spec-part.ts";

export class EndToEndSpecs {
  public static readonly TIMES_FILE: string = "spec-times.json";

  private static readonly PATTERN: string = "**/*.spec.ts";
  private static readonly DOCS_SHOTS: string = "docs-shots/";

  private readonly folder: string;
  private readonly platform: string;
  private readonly leavesOutDocsShots: boolean;

  public constructor(folder: string, platform: string, leavesOutDocsShots: boolean) {
    this.folder = folder;
    this.platform = platform;
    this.leavesOutDocsShots = leavesOutDocsShots;
  }

  public async selectAsync(part: SpecPart): Promise<PartSpecs> {
    const times = JsonFields.parse(await readFile(path.join(this.folder, EndToEndSpecs.TIMES_FILE), "utf8"), EndToEndSpecs.TIMES_FILE);
    const files = await this.listAsync();
    const timed = files.filter(t => times.has(t)).map(t => new SizedSpec(t, times.object(t).number(this.platform)));
    const usual = timed.reduce((sum, t) => sum + t.size, 0) / Math.max(1, timed.length);
    const untimed = files.filter(t => !times.has(t));
    const specs = [...timed, ...untimed.map(t => new SizedSpec(t, usual))];
    const chosen = part.select(specs);
    return new PartSpecs(chosen, specs.filter(t => chosen.includes(t.name)).reduce((sum, t) => sum + t.size, 0), untimed);
  }

  private async listAsync(): Promise<readonly string[]> {
    const files: string[] = [];
    for await (const file of glob(EndToEndSpecs.PATTERN, { cwd: this.folder }))
      files.push(file.replaceAll(path.sep, "/"));
    return files.filter(t => !this.leavesOutDocsShots || !t.startsWith(EndToEndSpecs.DOCS_SHOTS)).sort();
  }
}
