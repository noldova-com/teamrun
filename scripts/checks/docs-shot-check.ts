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
import { FoundDocsShot } from "./found-docs-shot.ts";
import type { ICheck } from "./interfaces/i-check.ts";

export class DocsShotCheck implements ICheck {
  public static readonly PAGES: string = "src/noldova.teamrun.docs/src/pages/";
  public static readonly SCREENSHOTS: string = "src/noldova.teamrun.docs/public/screenshots/";
  public static readonly SPECS: string = "src/noldova.teamrun/tests/e2e/docs-shots/";
  public static readonly WINDOW_SPECS: string = "src/noldova.teamrun.window/tests/docs-shots/";
  private static readonly MARKDOWN_EXTENSION: string = ".md";
  private static readonly SPEC_EXTENSION: string = ".spec.ts";
  private static readonly SHOT_EXTENSION: string = ".png";
  private static readonly DARK_SUFFIX: string = "-dark";
  private static readonly LINK: RegExp = /\(\/screenshots\/([^)\s]+?)\.png\)/gu;
  private static readonly TAKEN: RegExp = /DocsShot\.take(?:Around|Row|From|Span|DownTo)?Async\((?:[^,"()]+,\s*)?"([^"]+)"/gu;
  private static readonly LINE_SEPARATOR: string = "\n";

  private readonly root: string;
  private readonly files: RepositoryFiles;

  public readonly title: string = "Docs shots";

  public constructor(root: string, files: RepositoryFiles) {
    this.root = root;
    this.files = files;
  }

  public async runAsync(output: Writable): Promise<boolean> {
    const files = await this.files.listAsync();
    const findings: string[] = [];
    const taken = new Map<string, string>();
    const specs = files.filter(t => [DocsShotCheck.SPECS, DocsShotCheck.WINDOW_SPECS].some(s => t.startsWith(s)) && t.endsWith(DocsShotCheck.SPEC_EXTENSION));
    for (const file of specs)
      for (const found of DocsShotCheck.find(await this.readAsync(file), DocsShotCheck.TAKEN))
        if (taken.has(found.name))
          findings.push(`${file}:${found.line}: takes the docs shot "${found.name}" again, which ${taken.get(found.name)} already takes; `
            + "give each shot one spec.");
        else
          taken.set(found.name, `${file}:${found.line}`);
    const linked = new Set<string>();
    const shots = new Set(files.filter(t => t.startsWith(DocsShotCheck.SCREENSHOTS)).map(t => t.slice(DocsShotCheck.SCREENSHOTS.length)));
    for (const file of files.filter(t => t.startsWith(DocsShotCheck.PAGES) && t.endsWith(DocsShotCheck.MARKDOWN_EXTENSION)))
      for (const { name: link, line } of DocsShotCheck.find(await this.readAsync(file), DocsShotCheck.LINK)) {
        const name = link.endsWith(DocsShotCheck.DARK_SUFFIX) ? link.slice(0, -DocsShotCheck.DARK_SUFFIX.length) : link;
        linked.add(name);
        if (!taken.has(name))
          findings.push(`${file}:${line}: shows the screenshot "${link}${DocsShotCheck.SHOT_EXTENSION}", `
            + `which no spec in ${DocsShotCheck.SPECS} or ${DocsShotCheck.WINDOW_SPECS} takes; `
            + `take it with DocsShot.takeAsync(page, "${name}") or DocsShot.takeAsync("${name}", element) and run npm run docs:shots.`);
        for (const shot of [name, `${name}${DocsShotCheck.DARK_SUFFIX}`].map(t => `${t}${DocsShotCheck.SHOT_EXTENSION}`))
          if (taken.has(name) && !shots.has(shot))
            findings.push(`${file}:${line}: shows "${name}", but ${DocsShotCheck.SCREENSHOTS}${shot} is missing; `
              + "run npm run docs:shots and commit what it makes.");
      }
    for (const shot of [...shots].sort())
      if (!linked.has(DocsShotCheck.nameOf(shot)))
        findings.push(`${DocsShotCheck.SCREENSHOTS}${shot}: no docs page shows it; remove it, or link it from the page it belongs to.`);
    for (const [name, place] of taken)
      if (!linked.has(name))
        findings.push(`${place}: takes the docs shot "${name}", which no docs page shows; link it from its page or remove the shot.`);
    for (const finding of findings)
      output.write(`${finding}\n`);
    output.write(`Checked ${taken.size} docs shots against ${linked.size} screenshots the docs pages show.\n`);
    return findings.length === 0;
  }

  private async readAsync(file: string): Promise<string> {
    return await readFile(path.join(this.root, file), "utf8");
  }

  private static nameOf(shot: string): string {
    const name = shot.endsWith(DocsShotCheck.SHOT_EXTENSION) ? shot.slice(0, -DocsShotCheck.SHOT_EXTENSION.length) : shot;
    return name.endsWith(DocsShotCheck.DARK_SUFFIX) ? name.slice(0, -DocsShotCheck.DARK_SUFFIX.length) : name;
  }

  private static find(text: string, pattern: RegExp): readonly FoundDocsShot[] {
    const found: FoundDocsShot[] = [];
    for (const match of text.matchAll(pattern))
      found.push(new FoundDocsShot(match[1] ?? String.empty, text.slice(0, match.index).split(DocsShotCheck.LINE_SEPARATOR).length));
    return found;
  }
}
