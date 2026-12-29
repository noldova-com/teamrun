/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Writable } from "node:stream";

import "@noldova/context.core";

import { AppBundle } from "../packages/app-bundle.ts";
import { ProcessException } from "../processes/process.exception.ts";
import { NpmCi } from "./npm-ci.ts";

export class AppInstall {
  private static readonly ARGUMENTS: readonly string[] = ["ci", "--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error"];
  private static readonly SHOWN_FOLDER: string = "app/";
  private static readonly NPM_VARIABLE: string = "npm_execpath";
  private static readonly UNAVAILABLE: string = "npm_execpath is not set; run npm run install:app, which runs npm ci through npm.";

  private readonly environment: NodeJS.ProcessEnv;
  private readonly bundle: AppBundle;
  private readonly npmCi: NpmCi;

  public constructor(folder: string, environment: NodeJS.ProcessEnv, output: Writable, waitAsync?: (milliseconds: number) => Promise<void>, now?: () => number) {
    this.environment = environment;
    this.bundle = new AppBundle(folder);
    this.npmCi = new NpmCi(folder, AppInstall.SHOWN_FOLDER, AppInstall.ARGUMENTS, environment, output, waitAsync, now);
  }

  public async runAsync(): Promise<number> {
    const npm = this.environment[AppInstall.NPM_VARIABLE];
    if (Object.isUndefined(npm) || npm.length === 0)
      throw new ProcessException(AppInstall.UNAVAILABLE);
    return this.npmCi.runAsync(npm, false, () => this.bundle.forgetAsync());
  }
}
