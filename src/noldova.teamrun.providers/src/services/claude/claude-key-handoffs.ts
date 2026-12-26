/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

import "@noldova/context.core";
import type { IProviderApiKeys, ISecretWait } from "@noldova/teamrun.core";
import { ApiKeyVendor, ClaudeKeyGate, ErrorCode, type Provider } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import type { ApiKeyGrant } from "../../models/api-key-grant.js";
import { ClaudeKeyHandoff } from "../../models/claude-key-handoff.js";
import { ProcessSecret } from "../../models/process-secret.js";
import { SecretMask } from "../../models/secret-mask.js";
import { Resources } from "../../resources.js";
import { ClaudeDiagnostics } from "./claude-diagnostics.js";
import { ApiKeyCommand } from "../keys/api-key-command.js";
import { ApiKeyServer } from "../keys/api-key-server.js";

export class ClaudeKeyHandoffs {
  private static readonly POLICY_SCRIPT: URL = new URL("./read-claude-policy.js", import.meta.url);

  private readonly apiKeys: IProviderApiKeys | null;
  private readonly platform: string;
  private readonly server: ApiKeyServer;
  private readonly command: ApiKeyCommand;
  private readonly readPolicy: (environment: NodeJS.ProcessEnv) => Promise<string>;
  private readonly diagnostics: ClaudeDiagnostics;

  public constructor(apiKeys: IProviderApiKeys | null, folder: string, platform: string = process.platform,
    server: ApiKeyServer = new ApiKeyServer(folder), command: ApiKeyCommand = new ApiKeyCommand(platform),
    readPolicy: (environment: NodeJS.ProcessEnv) => Promise<string> = ClaudeKeyHandoffs.readPolicyAsync,
    diagnostics: ClaudeDiagnostics = new ClaudeDiagnostics()) {
    this.apiKeys = apiKeys;
    this.platform = platform;
    this.server = server;
    this.command = command;
    this.readPolicy = readPolicy;
    this.diagnostics = diagnostics;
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

  public static readsDescriptor(platform: string, version: string | null): boolean {
    return platform !== Resources.windowsPlatform && ClaudeKeyGate.readsDescriptor(version);
  }

  public async handOffAsync(provider: Provider | null, version: string | null, environment: NodeJS.ProcessEnv = process.env,
    wait: ISecretWait | null = null): Promise<ClaudeKeyHandoff> {
    if (Object.isNull(provider) || Object.isNull(provider.apiKeyId)) {
      await this.keepStoredMasksAsync(wait);
      return ClaudeKeyHandoff.none;
    }
    await this.refuseManagedRouteAsync(environment);
    const key = await this.readAsync(provider, wait);
    const mask = new SecretMask(key);
    this.diagnostics.keep(mask);
    await this.keepStoredMasksAsync(wait);
    if (!ClaudeKeyHandoffs.readsDescriptor(this.platform, version)) {
      const grant = await this.issueAsync(key);
      return new ClaudeKeyHandoff(grant, null, { apiKeyHelper: this.command.commandOf(grant) }, Resources.claudeKeyRoute, {}, mask);
    }
    return new ClaudeKeyHandoff(null, new ProcessSecret(key), {}, Resources.claudeKeyRoute,
      { [Resources.claudeKeyDescriptorVariable]: String(Resources.processSecretDescriptor) }, mask);
  }

  public async keepMasksAsync(provider: Provider | null, wait: ISecretWait | null = null): Promise<void> {
    if (Object.isNull(this.apiKeys)) {
      if (!Object.isNull(provider) && !Object.isNull(provider.apiKeyId))
        throw new InvalidOperationException(Resources.apiKeyUnreadable);
      return;
    }
    const reading = this.apiKeys.readVendorKeysAsync(ApiKeyVendor.Anthropic);
    for (const key of await (wait?.awaitAsync(reading) ?? reading))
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

  public async keepStoredMasksAsync(wait: ISecretWait | null = null): Promise<void> {
    try {
      await this.keepMasksAsync(null, wait);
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

  private async readAsync(provider: Provider, wait: ISecretWait | null): Promise<string> {
    let key: string | null;
    try {
      const reading = Object.isNull(this.apiKeys) ? Promise.resolve(null) : this.apiKeys.readAsync(provider);
      key = await (wait?.awaitAsync(reading) ?? reading);
    }
    catch {
      key = null;
    }
    if (Object.isNull(key) || String.isNullOrWhitespace(key) || Resources.processSecretBreakPattern.test(key))
      throw new InvalidOperationException(Resources.apiKeyUnreadable);
    return key;
  }

  private async issueAsync(key: string): Promise<ApiKeyGrant> {
    try {
      return await this.server.issueAsync(key);
    }
    catch {
      throw new InvalidOperationException(Resources.apiKeyUnreadable);
    }
  }
}
