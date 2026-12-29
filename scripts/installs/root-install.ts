/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import path from "node:path";
import type { Writable } from "node:stream";

import type { LeftOutPackage } from "./left-out-package.ts";
import { NpmCi } from "./npm-ci.ts";

export class RootInstall {
  public static readonly WITH_SCRIPTS_OPTION: string = "--with-scripts";

  private static readonly ARGUMENTS: readonly string[] = ["ci", "--ignore-scripts", "--no-audit", "--no-fund"];
  private static readonly WITH_SCRIPTS_ARGUMENTS: readonly string[] = ["ci", "--no-audit", "--no-fund"];
  private static readonly MODULES_FOLDER: string = "node_modules";
  private static readonly NPM_VARIABLE: string = "npm_execpath";
  private static readonly SUCCESS_EXIT_CODE: number = 0;
  private static readonly FAILED_EXIT_CODE: number = 1;
  private static readonly INSTALLING: string = "The root has no node_modules, so npm ci installs the root's and src/'s packages first, with install scripts off.\n";
  private static readonly UNAVAILABLE: string = "The root has no node_modules and npm_execpath is not set; run npm run build, which installs the packages through npm.\n";
  private static readonly UNAVAILABLE_WITH_SCRIPTS: string = "npm_execpath is not set; run npm run install:root, which runs npm ci through npm.\n";

  private readonly root: string;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly output: Writable;
  private readonly isWithScripts: boolean;
  private readonly npmCi: NpmCi;

  public constructor(root: string, environment: NodeJS.ProcessEnv, output: Writable, isWithScripts: boolean = false,
    waitAsync?: (milliseconds: number) => Promise<void>, now?: () => number) {
    this.root = root;
    this.environment = environment;
    this.output = output;
    this.isWithScripts = isWithScripts;
    this.npmCi = new NpmCi(root, "", isWithScripts ? RootInstall.WITH_SCRIPTS_ARGUMENTS : RootInstall.ARGUMENTS, environment, output, waitAsync, now);
  }

  private static formatAbsent(absent: readonly LeftOutPackage[]): string {
    return `The root's node_modules lacks ${absent.join(", ")}, which package-lock.json locks for this system`;
  }

  public async runAsync(): Promise<number> {
    const isInstalled = !this.isWithScripts && existsSync(path.join(this.root, RootInstall.MODULES_FOLDER));
    const absent = isInstalled ? this.npmCi.findLeftOut() : [];
    if (isInstalled && absent.length === 0)
      return RootInstall.SUCCESS_EXIT_CODE;
    const npm = this.environment[RootInstall.NPM_VARIABLE];
    if (npm === undefined || npm.length === 0) {
      this.output.write(this.isWithScripts ? RootInstall.UNAVAILABLE_WITH_SCRIPTS
        : isInstalled ? `${RootInstall.formatAbsent(absent)}, and npm_execpath is not set; run npm run build, which installs the packages again through npm.\n`
          : RootInstall.UNAVAILABLE);
      return RootInstall.FAILED_EXIT_CODE;
    }
    if (isInstalled)
      this.output.write(`${RootInstall.formatAbsent(absent)}, so npm ci installs the packages again, with install scripts off.\n`);
    else if (!this.isWithScripts)
      this.output.write(RootInstall.INSTALLING);
    return this.npmCi.runAsync(npm, isInstalled);
  }
}

if (import.meta.main)
  process.exitCode = await new RootInstall(process.cwd(), process.env, process.stdout, process.argv.includes(RootInstall.WITH_SCRIPTS_OPTION)).runAsync();
