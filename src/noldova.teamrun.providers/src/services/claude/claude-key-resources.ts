/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class ClaudeKeyResources {
  public static readonly keyPath: string = "/";
  public static readonly loopbackAddress: string = "127.0.0.1";
  public static readonly authorizationHeader: string = "Authorization";
  public static readonly utf8Encoding: BufferEncoding = "utf8";
  public static readonly errorEvent: string = "error";
  public static readonly okStatus: number = 200;
  public static readonly failedExit: number = 1;
  public static readonly managedSource: string = "managed";
  public static readonly policyClear: string = "clear";
  public static readonly policyReroutes: string = "reroutes";
  public static readonly policyHelper: string = "helper";
  public static readonly apiAddress: string = "https://api.anthropic.com";
  public static readonly baseUrlVariable: string = "ANTHROPIC_BASE_URL";
  public static readonly authTokenVariable: string = "ANTHROPIC_AUTH_TOKEN";
  public static readonly apiKeyVariable: string = "ANTHROPIC_API_KEY";
  public static readonly clearedVariables: readonly string[] = ["CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY",
    "CLAUDE_CODE_USE_MANTLE", "CLAUDE_CODE_USE_ANTHROPIC_AWS", "CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD", "ANTHROPIC_BEDROCK_BASE_URL",
    "ANTHROPIC_BEDROCK_MANTLE_BASE_URL", "ANTHROPIC_VERTEX_BASE_URL", "ANTHROPIC_FOUNDRY_BASE_URL", "ANTHROPIC_FOUNDRY_RESOURCE", "ANTHROPIC_AWS_BASE_URL",
    "ANTHROPIC_GOOGLE_CLOUD_BASE_URL", "AWS_BEARER_TOKEN_BEDROCK", "ANTHROPIC_FOUNDRY_API_KEY", "ANTHROPIC_FOUNDRY_AUTH_TOKEN", "ANTHROPIC_AWS_API_KEY",
    "ANTHROPIC_CUSTOM_HEADERS", "CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CODE_CLIENT_CERT", "CLAUDE_CODE_CLIENT_KEY", "CLAUDE_CODE_CLIENT_KEY_PASSPHRASE"];
  public static readonly keyRoute: Readonly<Record<string, string>> = Object.fromEntries([
    ...ClaudeKeyResources.clearedVariables.map(t => [t, String.empty]), [ClaudeKeyResources.baseUrlVariable, ClaudeKeyResources.apiAddress],
    [ClaudeKeyResources.authTokenVariable, String.empty], [ClaudeKeyResources.apiKeyVariable, String.empty]]);

  public static formatBearerValue(token: string): string {
    return `Bearer ${token}`;
  }
}
