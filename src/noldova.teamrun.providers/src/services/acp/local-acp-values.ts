/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ISharedMcpSecrets } from "@noldova/teamrun.core";

import { AgentLaunchException } from "../../exceptions/agent-launch.exception.js";
import type { LocalAcpCommand } from "../../models/local-acp-command.js";
import { Resources } from "../../resources.js";
import { FailureDescriber } from "../failure-describer.js";

export class LocalAcpValues {
  private readonly command: LocalAcpCommand;
  private readonly secrets: ISharedMcpSecrets;
  private saved: Readonly<Record<string, string>> | null = null;

  public constructor(command: LocalAcpCommand, secrets: ISharedMcpSecrets) {
    this.command = command;
    this.secrets = secrets;
  }

  public get current(): Readonly<Record<string, string>> {
    return this.saved ?? {};
  }

  public async readAsync(): Promise<void> {
    if (!Object.isNull(this.saved))
      return;
    const values: Record<string, string> = {};
    for (const secret of this.command.secrets) {
      const value = await this.secrets.readAsync(secret.reference).catch((error: unknown) => {
        throw new AgentLaunchException(Resources.formatLocalAcpSecretUnreadable(this.command.name, secret.variable, FailureDescriber.describe(error)));
      });
      if (Object.isNull(value))
        throw new AgentLaunchException(Resources.formatLocalAcpSecretMissing(this.command.name, secret.variable));
      values[secret.variable] = value;
    }
    this.saved = values;
  }
}
