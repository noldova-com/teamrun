/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import type { RepositoryFiles } from "../repository/repository-files.ts";
import type { ICheck } from "./interfaces/i-check.ts";

export class IconButtonTooltipCheck implements ICheck {
  private static readonly SOURCE: RegExp = /^src\/[^/]+\/src\/.*(?:\.html|(?<!\.d)\.ts)$/;
  private static readonly TAG: RegExp = /<[a-z][\w-]*(?:\s+[^\s=>"'/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*\s*\/?>/g;
  private static readonly VALUES: RegExp = /=\s*(?:"[^"]*"|'[^']*')/g;
  private static readonly ICON_BUTTON: RegExp = /\snol-icon-button(?=[\s/>])/;
  private static readonly TOOLTIP: RegExp = /\s(?:\[nolTooltip\]|nolTooltip)(?=[\s/>])/;
  private static readonly INERT: RegExp = /\sinert(?=[\s/>])/;
  private static readonly LINE_SEPARATOR: string = "\n";

  private readonly root: string;
  private readonly files: RepositoryFiles;

  public readonly title: string = "Icon button tooltips";

  public constructor(root: string, files: RepositoryFiles) {
    this.root = root;
    this.files = files;
  }

  public async runAsync(output: Writable): Promise<boolean> {
    const findings: string[] = [];
    let count = 0;
    for (const file of (await this.files.listAsync()).filter(t => IconButtonTooltipCheck.SOURCE.test(t))) {
      const text = await readFile(path.join(this.root, ...file.split("/")), "utf8");
      for (const match of text.matchAll(IconButtonTooltipCheck.TAG)) {
        const names = match[0].replace(IconButtonTooltipCheck.VALUES, String.empty);
        if (!IconButtonTooltipCheck.ICON_BUTTON.test(names) || IconButtonTooltipCheck.INERT.test(names))
          continue;
        count++;
        if (!IconButtonTooltipCheck.TOOLTIP.test(names))
          findings.push(`${file}:${text.slice(0, match.index).split(IconButtonTooltipCheck.LINE_SEPARATOR).length}: `
            + "an icon button has no tooltip; show its label with [nolTooltip], or a short form of it.");
      }
    }
    if (count === 0) {
      output.write("Found no icon button in the templates, so the check read nothing.\n");
      return false;
    }
    for (const finding of findings)
      output.write(`${finding}\n`);
    output.write(`Checked the tooltips of ${count} icon buttons.\n`);
    return findings.length === 0;
  }
}
