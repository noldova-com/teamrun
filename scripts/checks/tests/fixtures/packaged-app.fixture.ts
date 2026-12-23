/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";

import { TypeOnlyPackageCheck } from "../../type-only-package-check.ts";
import { CheckOutput } from "./check-output.fixture.ts";

export class PackagedApp {
  private static readonly PREFIX: string = "type-only-";

  private readonly root: string;

  private constructor(root: string) {
    this.root = root;
  }

  public static async createAsync(packaging: unknown, packages: Readonly<Record<string, unknown>>): Promise<PackagedApp> {
    const root = await mkdtemp(path.join(tmpdir(), PackagedApp.PREFIX));
    await mkdir(path.join(root, "app"));
    await writeFile(path.join(root, "app", "package.json"), JSON.stringify({ desktop: { packaging } }));
    await writeFile(path.join(root, "app", "package-lock.json"), JSON.stringify({ lockfileVersion: 3, packages }));
    return new PackagedApp(root);
  }

  public async checkAsync(): Promise<CheckOutput> {
    let text = "";
    const output = new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } });
    const passed = await new TypeOnlyPackageCheck(this.root).runAsync(output);
    return new CheckOutput(passed, text);
  }

  public async removeAsync(): Promise<void> {
    await rm(this.root, { recursive: true, force: true });
  }
}
