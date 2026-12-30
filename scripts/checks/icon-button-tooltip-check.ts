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
import { CheckFinding } from "./check-finding.ts";
import type { ICheck } from "./interfaces/i-check.ts";

export class IconButtonTooltipCheck implements ICheck {
  private static readonly SOURCE: RegExp = /^src\/[^/]+\/src\/.*(?:\.html|(?<!\.d)\.ts)$/;
  private static readonly TAG: RegExp = /<[a-z][\w-]*(?:\s+[^\s=>"'/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*\s*\/?>/g;
  private static readonly ATTRIBUTE: RegExp = /\s([^\s=>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
  private static readonly ICON_BUTTON: RegExp = /\snol-icon-button(?=[\s/>=])/g;
  private static readonly ICON_BUTTON_NAME: string = "nol-icon-button";
  private static readonly INERT_NAME: string = "inert";
  private static readonly TOOLTIP: string = "nolTooltip";
  private static readonly TOOLTIP_OFF: string = "nolTooltipDisabled";
  private static readonly BLANK_BINDING: RegExp = /^\s*(?:(['"`])\s*\1|null|undefined)?\s*$/;
  private static readonly ALWAYS_ON: RegExp = /^\s*(?:true)?\s*$/;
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
      const tags = [...text.matchAll(IconButtonTooltipCheck.TAG)];
      const unread = [...text.matchAll(IconButtonTooltipCheck.ICON_BUTTON)].map(t => t.index)
        .filter(t => !tags.some(u => t > u.index && t < u.index + u[0].length));
      count += unread.length;
      const found = unread.map(t => new CheckFinding(t, "this icon button can't be read; put each of its attribute values in plain quotes."));
      for (const tag of tags) {
        const attributes = IconButtonTooltipCheck.attributesOf(tag[0]);
        if (!attributes.has(IconButtonTooltipCheck.ICON_BUTTON_NAME) || attributes.has(IconButtonTooltipCheck.INERT_NAME))
          continue;
        count++;
        const problem = IconButtonTooltipCheck.problemOf(attributes);
        if (!Object.isNull(problem))
          found.push(new CheckFinding(tag.index, problem));
      }
      for (const { index, problem } of found.toSorted((a, b) => a.index - b.index))
        findings.push(`${file}:${text.slice(0, index + 1).split(IconButtonTooltipCheck.LINE_SEPARATOR).length}: ${problem}`);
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

  private static attributesOf(tag: string): ReadonlyMap<string, string> {
    return new Map([...tag.matchAll(IconButtonTooltipCheck.ATTRIBUTE)].map(t => [t[1] ?? String.empty, t[2] ?? t[3] ?? String.empty]));
  }

  private static problemOf(attributes: ReadonlyMap<string, string>): string | null {
    const text = attributes.get(IconButtonTooltipCheck.TOOLTIP);
    const binding = attributes.get(`[${IconButtonTooltipCheck.TOOLTIP}]`);
    if (Object.isUndefined(text) && Object.isUndefined(binding))
      return "an icon button has no tooltip; show its label with [nolTooltip].";
    if (Object.isUndefined(binding) ? String.isNullOrWhitespace(text) : IconButtonTooltipCheck.BLANK_BINDING.test(binding))
      return "an icon button's tooltip is empty; show its label with [nolTooltip].";
    const off = attributes.get(IconButtonTooltipCheck.TOOLTIP_OFF) ?? attributes.get(`[${IconButtonTooltipCheck.TOOLTIP_OFF}]`);
    return !Object.isUndefined(off) && IconButtonTooltipCheck.ALWAYS_ON.test(off)
      ? "an icon button's tooltip is switched off for good; let it show the label."
      : null;
  }
}
