/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CliCommandResult } from "@noldova/desktop.cli";
import { MethodName, RunningSettings, RunningSettingsParams } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";
import type { TurnToken } from "./turn-token.js";

export class OwnSettingsCommand extends TeamRunCommand {
  public readonly name: string = Resources.ownSettingsCommand;
  private readonly token: TurnToken;

  public constructor(client: RuntimeClient, token: TurnToken) {
    super(client);
    this.token = token;
  }

  protected async runAsync(_values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const settings = RunningSettings.fromJson(await this.client.requestAsync(MethodName.RunningSettingsRead,
      new RunningSettingsParams(this.token.require()).toJson(), signal));
    return new CliCommandResult(settings.toJson(), Resources.formatRunningSettings(settings));
  }
}
