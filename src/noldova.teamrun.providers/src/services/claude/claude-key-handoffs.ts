/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { resolveSettings, type ResolveSettingsOptions, type Settings } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import { type IProviderApiKeys, SemanticVersion } from "@noldova/teamrun.core";
import type { Provider } from "@noldova/teamrun.protocol";

import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import type { ClaudeKeyGrant } from "../../models/claude-key-grant.js";
import { ClaudeKeyHandoff } from "../../models/claude-key-handoff.js";
import { ProcessSecret } from "../../models/process-secret.js";
import { SecretMask } from "../../models/secret-mask.js";
import { Resources } from "../../resources.js";
import { ClaudeKeyCommand } from "./claude-key-command.js";
import { ClaudeKeyServer } from "./claude-key-server.js";

export class ClaudeKeyHandoffs {
  private readonly apiKeys: IProviderApiKeys | null;
  private readonly platform: string;
  private readonly server: ClaudeKeyServer;
  private readonly command: ClaudeKeyCommand;
  private readonly readManaged: () => Promise<readonly Settings[]>;

  public constructor(apiKeys: IProviderApiKeys | null, folder: string, platform: string = process.platform,
    server: ClaudeKeyServer = new ClaudeKeyServer(apiKeys, folder), command: ClaudeKeyCommand = new ClaudeKeyCommand(platform),
    readManaged: () => Promise<readonly Settings[]> = ClaudeKeyHandoffs.readManagedAsync) {
    this.apiKeys = apiKeys;
    this.platform = platform;
    this.server = server;
    this.command = command;
    this.readManaged = readManaged;
  }

  public static async readManagedAsync(options: ResolveSettingsOptions = { settingSources: [] }): Promise<readonly Settings[]> {
    const resolved = await resolveSettings(options);
    return resolved.sources.filter(t => t.source === Resources.claudeManagedSource).map(t => t.settings);
  }

  public static reroutes(settings: Settings): boolean {
    if (!Object.isUndefined(settings.apiKeyHelper))
      return true;
    const environment = settings.env;
    if (Object.isUndefined(environment))
      return false;
    return Object.entries(Resources.claudeKeyRoute).some(([name, pinned]) => !Object.isUndefined(environment[name]) && environment[name] !== pinned);
  }

  public static readsDescriptor(platform: string, version: string | null): boolean {
    if (platform === Resources.windowsPlatform || Object.isNull(version))
      return false;
    return SemanticVersion.parse(version).compareTo(SemanticVersion.parse(Resources.claudeKeyDescriptorVersion)) >= 0;
  }

  public async handOffAsync(provider: Provider | null, version: string | null): Promise<ClaudeKeyHandoff> {
    if (Object.isNull(provider) || Object.isNull(provider.apiKeyId))
      return ClaudeKeyHandoff.none;
    await this.refuseManagedRouteAsync();
    const key = await this.readAsync(provider);
    const mask = new SecretMask(key);
    if (!ClaudeKeyHandoffs.readsDescriptor(this.platform, version)) {
      const grant = await this.issueAsync(provider);
      return new ClaudeKeyHandoff(grant, null, this.command.settingsOf(grant), Resources.claudeKeyRoute, {}, mask);
    }
    return new ClaudeKeyHandoff(null, new ProcessSecret(key), {}, Resources.claudeKeyRoute,
      { [Resources.claudeKeyDescriptorVariable]: String(Resources.processSecretDescriptor) }, mask);
  }

  public revokeAsync(handoff: ClaudeKeyHandoff): Promise<void> {
    if (!Object.isNull(handoff.secret))
      handoff.secret.revoke();
    return this.server.revokeAsync(handoff.grant);
  }

  private async refuseManagedRouteAsync(): Promise<void> {
    let managed: readonly Settings[];
    try {
      managed = await this.readManaged();
    }
    catch {
      throw new InvalidOperationException(Resources.claudeManagedRouteUnread);
    }
    if (managed.some(t => ClaudeKeyHandoffs.reroutes(t)))
      throw new InvalidOperationException(Resources.claudeManagedRoute);
  }

  private async readAsync(provider: Provider): Promise<string> {
    let key: string | null;
    try {
      key = Object.isNull(this.apiKeys) ? null : await this.apiKeys.readAsync(provider);
    }
    catch {
      key = null;
    }
    if (Object.isNull(key) || String.isNullOrWhitespace(key) || Resources.processSecretBreakPattern.test(key))
      throw new InvalidOperationException(Resources.apiKeyUnreadable);
    return key;
  }

  private async issueAsync(provider: Provider): Promise<ClaudeKeyGrant> {
    let grant: ClaudeKeyGrant | null;
    try {
      grant = await this.server.issueAsync(provider);
    }
    catch {
      grant = null;
    }
    if (Object.isNull(grant))
      throw new InvalidOperationException(Resources.apiKeyUnreadable);
    return grant;
  }
}
