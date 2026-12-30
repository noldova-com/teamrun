/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CliCommandResult } from "@noldova/desktop.cli";
import { MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class AskListCommand extends TeamRunCommand {
  public readonly name: string;

  public constructor(client: RuntimeClient, name: string) {
    super(client);
    this.name = name;
  }

  protected async runAsync(_values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const method = this.name === Resources.askProvidersCommand ? MethodName.AskProviderList : MethodName.AskTeammateList;
    const rows = await this.client.requestAsync(method, null, signal);
    return new CliCommandResult(rows, JSON.stringify(rows));
  }
}
