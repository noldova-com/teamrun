/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";

import { Resources } from "../resources.js";

export class CheckCommands {
  public readonly build: string | null;
  public readonly test: string | null;
  public readonly key: string;

  public constructor(build: string | null, test: string | null, key: string) {
    this.build = build;
    this.test = test;
    this.key = key;
  }

  public get all(): readonly string[] {
    return this.steps.map(([, command]) => command);
  }

  public get steps(): readonly (readonly [string, string])[] {
    return [...Object.isNull(this.build) ? [] : [[Resources.workCheckBuild, this.build] as const],
      ...Object.isNull(this.test) ? [] : [[Resources.workCheckTests, this.test] as const]];
  }
}
