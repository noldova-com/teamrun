/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

import { resolveSettings, type ResolveSettingsOptions, type Settings } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import type { IProviderApiKeys } from "@noldova/teamrun.core";
import { ApiKeyVendor, ClaudeKeyGate, ErrorCode, type Provider } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import type { ClaudeKeyGrant } from "../../models/claude-key-grant.js";
import { ClaudeKeyHandoff } from "../../models/claude-key-handoff.js";
import { ProcessSecret } from "../../models/process-secret.js";
import { SecretMask } from "../../models/secret-mask.js";
import { Resources } from "../../resources.js";
import { ClaudeDiagnostics } from "./claude-diagnostics.js";
import { ClaudeKeyCommand } from "./claude-key-command.js";
import { ClaudeKeyServer } from "./claude-key-server.js";

export class ClaudeKeyHandoffs {
  private static readonly POLICY_SCRIPT: URL = new URL("./read-claude-policy.js", import.meta.url);

  private readonly apiKeys: IProviderApiKeys | null;
  private readonly platform: string;
  private readonly server: ClaudeKeyServer;
  private readonly command: ClaudeKeyCommand;
  private readonly readPolicy: (environment: NodeJS.ProcessEnv) => Promise<string>;
  private readonly diagnostics: ClaudeDiagnostics;

  public constructor(apiKeys: IProviderApiKeys | null, folder: string, platform: string = process.platform,
    server: ClaudeKeyServer = new ClaudeKeyServer(folder), command: ClaudeKeyCommand = new ClaudeKeyCommand(platform),
    readPolicy: (environment: NodeJS.ProcessEnv) => Promise<string> = ClaudeKeyHandoffs.readPolicyAsync,
    diagnostics: ClaudeDiagnostics = new ClaudeDiagnostics()) {
    this.apiKeys = apiKeys;
    this.platform = platform;
    this.server = server;
    this.command = command;
    this.readPolicy = readPolicy;
    this.diagnostics = diagnostics;
  }

  public static async readManagedAsync(options: ResolveSettingsOptions = { settingSources: [] }): Promise<readonly Settings[]> {
    const resolved = await resolveSettings(options);
    return resolved.sources.filter(t => t.source === Resources.claudeManagedSource).map(t => t.settings);
  }

  public static readPolicyAsync(environment: NodeJS.ProcessEnv, script: string = fileURLToPath(ClaudeKeyHandoffs.POLICY_SCRIPT)): Promise<string> {
    const options = { env: { ...environment, [Resources.electronRunAsNodeVariable]: Resources.enabledValue }, timeout: Resources.claudePolicyTimeout,
      windowsHide: true, encoding: Resources.utf8Encoding };
    return new Promise<string>((resolve, reject) => {
      execFile(process.execPath, [script], options, (error: Error | null, stdout: string) => {
        const verdict = stdout.trim();
        if (Object.isNull(error) && Resources.claudePolicyVerdicts.includes(verdict))
          resolve(verdict);
        else
          reject(new InvalidOperationException(Resources.claudeManagedRouteUnread));
      });
    });
  }

  public static verdictOf(managed: readonly Settings[]): string {
    if (managed.some(t => ClaudeKeyHandoffs.reroutes(t)))
      return Resources.claudePolicyReroutes;
    return managed.some(t => !Object.isUndefined(t.policyHelper)) ? Resources.claudePolicyHelper : Resources.claudePolicyClear;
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
    return platform !== Resources.windowsPlatform && ClaudeKeyGate.readsDescriptor(version);
  }

  public async handOffAsync(provider: Provider | null, version: string | null, environment: NodeJS.ProcessEnv = process.env): Promise<ClaudeKeyHandoff> {
    if (Object.isNull(provider) || Object.isNull(provider.apiKeyId)) {
      await this.keepStoredMasksAsync();
      return ClaudeKeyHandoff.none;
    }
    await this.refuseManagedRouteAsync(environment);
    const key = await this.readAsync(provider);
    const mask = new SecretMask(key);
    this.diagnostics.keep(mask);
    await this.keepStoredMasksAsync();
    if (!ClaudeKeyHandoffs.readsDescriptor(this.platform, version)) {
      const grant = await this.issueAsync(key);
      return new ClaudeKeyHandoff(grant, null, this.command.settingsOf(grant), Resources.claudeKeyRoute, {}, mask);
    }
    return new ClaudeKeyHandoff(null, new ProcessSecret(key), {}, Resources.claudeKeyRoute,
      { [Resources.claudeKeyDescriptorVariable]: String(Resources.processSecretDescriptor) }, mask);
  }

  public async keepMasksAsync(provider: Provider | null): Promise<void> {
    if (Object.isNull(this.apiKeys)) {
      if (!Object.isNull(provider) && !Object.isNull(provider.apiKeyId))
        throw new InvalidOperationException(Resources.apiKeyUnreadable);
      return;
    }
    for (const key of await this.apiKeys.readVendorKeysAsync(ApiKeyVendor.Anthropic))
      if (!String.isNullOrWhitespace(key))
        this.diagnostics.keep(new SecretMask(key));
    for (const removed of await this.apiKeys.readRemovedDigestsAsync(ApiKeyVendor.Anthropic))
      this.diagnostics.keep(new SecretMask(removed));
  }

  public revokeAsync(handoff: ClaudeKeyHandoff): Promise<void> {
    if (!Object.isNull(handoff.secret))
      handoff.secret.revoke();
    return this.server.revokeAsync(handoff.grant);
  }

  public async keepStoredMasksAsync(): Promise<void> {
    try {
      await this.keepMasksAsync(null);
    }
    catch (error) {
      if (error instanceof ServiceException && error.info.name === ErrorCode.Unavailable)
        throw new InvalidOperationException(Resources.formatClaudeStoredKeyUnreadable(error.info.message));
      throw error;
    }
  }

  private async refuseManagedRouteAsync(environment: NodeJS.ProcessEnv): Promise<void> {
    let verdict: string;
    try {
      verdict = await this.readPolicy(environment);
    }
    catch {
      throw new InvalidOperationException(Resources.claudeManagedRouteUnread);
    }
    if (verdict !== Resources.claudePolicyClear)
      throw new InvalidOperationException(verdict === Resources.claudePolicyReroutes ? Resources.claudeManagedRoute
        : verdict === Resources.claudePolicyHelper ? Resources.claudeManagedHelper : Resources.claudeManagedRouteUnread);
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

  private async issueAsync(key: string): Promise<ClaudeKeyGrant> {
    try {
      return await this.server.issueAsync(key);
    }
    catch {
      throw new InvalidOperationException(Resources.apiKeyUnreadable);
    }
  }
}
