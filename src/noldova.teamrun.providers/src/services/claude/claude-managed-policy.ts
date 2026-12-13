/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { resolveSettings, type ResolveSettingsOptions, type Settings } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";

import { ClaudeKeyResources } from "./claude-key-resources.js";

export class ClaudeManagedPolicy {
  public static async readAsync(options: ResolveSettingsOptions = { settingSources: [] }): Promise<readonly Settings[]> {
    const resolved = await resolveSettings(options);
    return resolved.sources.filter(t => t.source === ClaudeKeyResources.managedSource).map(t => t.settings);
  }

  public static verdictOf(managed: readonly Settings[]): string {
    if (managed.some(t => ClaudeManagedPolicy.reroutes(t)))
      return ClaudeKeyResources.policyReroutes;
    return managed.some(t => !Object.isUndefined(t.policyHelper)) ? ClaudeKeyResources.policyHelper : ClaudeKeyResources.policyClear;
  }

  public static reroutes(settings: Settings): boolean {
    if (!Object.isUndefined(settings.apiKeyHelper))
      return true;
    const environment = settings.env;
    if (Object.isUndefined(environment))
      return false;
    return Object.entries(ClaudeKeyResources.keyRoute).some(([name, pinned]) => !Object.isUndefined(environment[name]) && environment[name] !== pinned);
  }
}
