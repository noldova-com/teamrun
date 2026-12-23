/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CliCommandResult } from "@noldova/desktop.cli";
import { MethodName, PersonFlag, PersonFlagAddParams } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";
import type { TurnToken } from "./turn-token.js";

export class FlagForPersonCommand extends TeamRunCommand {
  public readonly name: string = Resources.flagForPersonCommand;
  private readonly token: TurnToken;

  public constructor(client: RuntimeClient, token: TurnToken) {
    super(client);
    this.token = token;
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const params = new PersonFlagAddParams(this.token.require(), values.readWords(Resources.lineValue),
      values.readOptionalText(Resources.answerValue));
    const flag = PersonFlag.fromJson(await this.client.requestAsync(MethodName.PersonFlagAdd, params.toJson(), signal));
    return new CliCommandResult(flag.toJson(), Resources.formatFlagged(flag));
  }
}
