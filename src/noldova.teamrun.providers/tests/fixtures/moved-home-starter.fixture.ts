/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";

import { NodeProcessStarter, ProcessTerminator } from "@noldova/teamrun.providers";

export class MovedHomeStarter extends NodeProcessStarter {
  private readonly marker: string;
  private readonly home: string;

  public constructor(marker: string, home: string) {
    super(new ProcessTerminator(process.platform));
    this.marker = marker;
    this.home = home;
  }

  public override async readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    const environment = await super.readEnvironmentAsync(own);
    return existsSync(this.marker) ? { ...environment, HOME: this.home, USERPROFILE: this.home } : environment;
  }
}
