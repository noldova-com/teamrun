/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { glob, readFile, stat } from "node:fs/promises";
import path from "node:path";

import "@noldova/context.core";

import { JsonFields } from "../totals/json-fields.ts";
import { PartSpecs } from "./part-specs.ts";
import { SizedSpec } from "./sized-spec.ts";
import type { SpecPart } from "./spec-part.ts";

export class EndToEndSpecs {
  public static readonly FOLDER: string = "src/noldova.teamrun/tests/e2e";
  public static readonly TIMES_FILE: string = "spec-times.json";

  private static readonly PATTERN: string = "**/*.spec.ts";
  private static readonly DOCS_SHOTS: string = "docs-shots/";

  private readonly folder: string;
  private readonly target: string;
  private readonly leavesOutDocsShots: boolean;

  public constructor(folder: string, target: string, leavesOutDocsShots: boolean) {
    this.folder = folder;
    this.target = target;
    this.leavesOutDocsShots = leavesOutDocsShots;
  }

  public static async listAsync(folder: string): Promise<readonly string[]> {
    const files: string[] = [];
    for await (const file of glob(EndToEndSpecs.PATTERN, { cwd: folder }))
      files.push(file.replaceAll(path.sep, "/"));
    return files.sort();
  }

  public async selectAsync(part: SpecPart): Promise<PartSpecs> {
    const times = JsonFields.parse(await readFile(path.join(this.folder, EndToEndSpecs.TIMES_FILE), "utf8"), EndToEndSpecs.TIMES_FILE);
    const files = (await EndToEndSpecs.listAsync(this.folder)).filter(t => !this.leavesOutDocsShots || !t.startsWith(EndToEndSpecs.DOCS_SHOTS));
    const untimed = files.filter(t => !times.has(t) || !times.object(t).has(this.target));
    const timed = files.filter(t => !untimed.includes(t)).map(t => new SizedSpec(t, times.object(t).number(this.target)));
    const specs = [...timed, ...await this.estimateAsync(untimed, timed)];
    const chosen = part.select(specs);
    return new PartSpecs(chosen, specs.filter(t => chosen.includes(t.name)).reduce((sum, t) => sum + t.size, 0), untimed);
  }

  private async estimateAsync(untimed: readonly string[], timed: readonly SizedSpec[]): Promise<readonly SizedSpec[]> {
    let bytes = 0;
    for (const spec of timed)
      bytes += await this.sizeAsync(spec.name);
    const secondsPerByte = timed.reduce((sum, t) => sum + t.size, 0) / Math.max(1, bytes);
    const specs: SizedSpec[] = [];
    for (const file of untimed)
      specs.push(new SizedSpec(file, await this.sizeAsync(file) * secondsPerByte));
    return specs;
  }

  private async sizeAsync(file: string): Promise<number> {
    return (await stat(path.join(this.folder, file))).size;
  }
}
