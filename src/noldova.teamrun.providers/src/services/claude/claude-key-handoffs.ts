/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IProviderApiKeys } from "@noldova/teamrun.core";
import type { Provider } from "@noldova/teamrun.protocol";

import { ClaudeKeyHandoff } from "../../models/claude-key-handoff.js";
import { ProcessSecret } from "../../models/process-secret.js";
import { Resources } from "../../resources.js";
import { ClaudeKeyCommand } from "./claude-key-command.js";
import { ClaudeKeyServer } from "./claude-key-server.js";

export class ClaudeKeyHandoffs {
  private readonly apiKeys: IProviderApiKeys | null;
  private readonly platform: string;
  private readonly server: ClaudeKeyServer;
  private readonly command: ClaudeKeyCommand;

  public constructor(apiKeys: IProviderApiKeys | null, folder: string, platform: string = process.platform,
    server: ClaudeKeyServer = new ClaudeKeyServer(apiKeys, folder), command: ClaudeKeyCommand = new ClaudeKeyCommand(process.platform)) {
    this.apiKeys = apiKeys;
    this.platform = platform;
    this.server = server;
    this.command = command;
  }

  public async handOffAsync(provider: Provider | null): Promise<ClaudeKeyHandoff> {
    if (this.platform === Resources.windowsPlatform) {
      const grant = await this.server.issueAsync(provider);
      return Object.isNull(grant) ? ClaudeKeyHandoff.none : new ClaudeKeyHandoff(grant, null, this.command.settingsOf(grant), {});
    }
    const key = Object.isNull(provider) || Object.isNull(this.apiKeys) ? null : await this.apiKeys.readAsync(provider);
    return Object.isNull(key) ? ClaudeKeyHandoff.none
      : new ClaudeKeyHandoff(null, new ProcessSecret(key), {}, { [Resources.claudeKeyDescriptorVariable]: String(Resources.processSecretDescriptor) });
  }

  public revokeAsync(handoff: ClaudeKeyHandoff): Promise<void> {
    return this.server.revokeAsync(handoff.grant);
  }
}
