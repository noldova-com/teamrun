/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import { DocsShotCheck } from "./checks/docs-shot-check.ts";
import { DocsShotPage } from "./documents/docs-shot-page.ts";

export class CompareDocsShots {
  public static readonly FOLDER: string = "_build/docs-shots";
  private static readonly USAGE: string = "Usage: npm run docs:shots:compare [-- <folder with the old pictures>]\n";
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly EXTENSION: string = ".png";
  private static readonly COMMIT: string = "HEAD";
  private static readonly OUTPUT_LIMIT: number = 64 * 1024 * 1024;

  private readonly root: string;
  private readonly output: Writable;

  public constructor(root: string, output: Writable) {
    this.root = root;
    this.output = output;
  }

  public async runAsync(args: readonly string[]): Promise<number> {
    const [folder, ...rest] = args;
    if (rest.length > 0 || !Object.isUndefined(folder) && !existsSync(folder)) {
      this.output.write(CompareDocsShots.USAGE);
      return CompareDocsShots.USAGE_EXIT_CODE;
    }
    await this.compareAsync(folder);
    return 0;
  }

  public async compareAsync(folder?: string): Promise<readonly string[]> {
    const before = Object.isUndefined(folder) ? this.committed() : await CompareDocsShots.readAsync(folder);
    const after = await CompareDocsShots.readAsync(path.join(this.root, DocsShotCheck.SCREENSHOTS));
    const names = [...new Set([...before.keys(), ...after.keys()])].sort();
    const changed = names.filter(t => {
      const [old, taken] = [before.get(t), after.get(t)];
      return Object.isUndefined(old) || Object.isUndefined(taken) || !old.equals(taken);
    });
    const page = await new DocsShotPage(path.join(this.root, CompareDocsShots.FOLDER)).writeAsync(changed, before, after);
    for (const name of changed)
      this.output.write(`${name}${!before.has(name) ? " (new)" : !after.has(name) ? " (gone)" : String.empty}\n`);
    this.output.write(`${changed.length} of ${names.length} pictures differ. Old and new side by side: ${path.relative(this.root, page)}\n`);
    return changed;
  }

  private committed(): ReadonlyMap<string, Buffer> {
    const listed = this.git(["ls-tree", "--name-only", CompareDocsShots.COMMIT, DocsShotCheck.SCREENSHOTS]).toString("utf8");
    return new Map(listed.split("\n").filter(t => t.endsWith(CompareDocsShots.EXTENSION))
      .map((t): [string, Buffer] => [path.posix.basename(t), this.git(["cat-file", "blob", `${CompareDocsShots.COMMIT}:${t}`])]));
  }

  private git(gitArguments: readonly string[]): Buffer {
    return execFileSync("git", [...gitArguments], { cwd: this.root, maxBuffer: CompareDocsShots.OUTPUT_LIMIT });
  }

  private static async readAsync(folder: string): Promise<ReadonlyMap<string, Buffer>> {
    const pictures = new Map<string, Buffer>();
    for (const name of (await readdir(folder)).filter(t => t.endsWith(CompareDocsShots.EXTENSION)))
      pictures.set(name, await readFile(path.join(folder, name)));
    return pictures;
  }
}

if (import.meta.main)
  process.exitCode = await new CompareDocsShots(process.cwd(), process.stdout).runAsync(process.argv.slice(2));
