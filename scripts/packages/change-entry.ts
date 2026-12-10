/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { SetVersionException } from "./set-version.exception.ts";

export class ChangeEntry {
  public static readonly FOLDER: string = "changes";
  public static readonly GUIDE: string = "README.md";
  public static readonly SECTIONS: readonly string[] = ["Added", "Changed", "Deprecated", "Removed", "Fixed", "Security"];
  private static readonly SECTION_START: string = "### ";
  private static readonly ENTRY_START: string = "- ";
  private static readonly HEADING_START: string = "#";
  private static readonly NAME_PATTERN: RegExp = /^(\d+)(-[a-z0-9]+)*\.md$/;

  public readonly file: string;
  public readonly section: string;
  public readonly lines: readonly string[];

  public constructor(file: string, section: string, lines: readonly string[]) {
    this.file = file;
    this.section = section;
    this.lines = lines;
  }

  public get issue(): number {
    return Number(ChangeEntry.NAME_PATTERN.exec(path.posix.basename(this.file))?.[1] ?? 0);
  }

  public static isEntry(file: string): boolean {
    return path.posix.dirname(file) === ChangeEntry.FOLDER && path.posix.extname(file) === ".md" && path.posix.basename(file) !== ChangeEntry.GUIDE;
  }

  public static findings(file: string, text: string): readonly string[] {
    const findings: string[] = [];
    if (!ChangeEntry.NAME_PATTERN.test(path.posix.basename(file)))
      findings.push(`${file}: is named after no issue; name it <issue>.md, or <issue>-<word>.md for a second entry of the same issue.`);
    const [heading = "", gap = "", ...rest] = ChangeEntry.linesOf(text);
    if (!heading.startsWith(ChangeEntry.SECTION_START) || !ChangeEntry.SECTIONS.includes(heading.slice(ChangeEntry.SECTION_START.length)))
      findings.push(`${file}:1: names no known section; its first line is "### " and one of ${ChangeEntry.SECTIONS.join(", ")}.`);
    if (gap.length > 0)
      findings.push(`${file}:2: must be empty, between the section and the entry.`);
    if (rest.length === 0 || !(rest[0] ?? "").startsWith(ChangeEntry.ENTRY_START))
      findings.push(`${file}:3: holds no entry; the entry's text starts "- " under the section.`);
    const nested = rest.findIndex(t => t.startsWith(ChangeEntry.HEADING_START));
    if (nested >= 0)
      findings.push(`${file}:${nested + 3}: is a heading; an entry file holds one section.`);
    return findings;
  }

  public static parse(file: string, text: string): ChangeEntry {
    const [finding] = ChangeEntry.findings(file, text);
    if (finding !== undefined)
      throw new SetVersionException(finding);
    const [heading = "", , ...rest] = ChangeEntry.linesOf(text);
    return new ChangeEntry(file, heading.slice(ChangeEntry.SECTION_START.length), rest);
  }

  private static linesOf(text: string): readonly string[] {
    const lines = text.split("\n");
    while (lines.length > 0 && (lines.at(-1) ?? "").trim().length === 0)
      lines.pop();
    return lines;
  }
}
