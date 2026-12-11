/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Settings } from "@anthropic-ai/claude-agent-sdk";

import type { ClaudeKeyGrant } from "./claude-key-grant.js";
import type { ProcessSecret } from "./process-secret.js";
import type { SecretMask } from "./secret-mask.js";

export class ClaudeKeyHandoff {
  public static readonly none: ClaudeKeyHandoff = new ClaudeKeyHandoff(null, null, {}, {}, {}, null);

  public readonly grant: ClaudeKeyGrant | null;
  public readonly secret: ProcessSecret | null;
  public readonly settings: Settings;
  public readonly settingsEnvironment: Readonly<Record<string, string>>;
  public readonly environment: Readonly<Record<string, string>>;
  public readonly mask: SecretMask | null;

  public constructor(grant: ClaudeKeyGrant | null, secret: ProcessSecret | null, settings: Settings, settingsEnvironment: Readonly<Record<string, string>>,
    environment: Readonly<Record<string, string>>, mask: SecretMask | null) {
    this.grant = grant;
    this.secret = secret;
    this.settings = settings;
    this.settingsEnvironment = settingsEnvironment;
    this.environment = environment;
    this.mask = mask;
  }

  public get isKeyed(): boolean {
    return !Object.isNull(this.mask);
  }

  public get flagSettings(): Settings {
    return Object.keys(this.settingsEnvironment).length === 0 ? this.settings : { ...this.settings, env: { ...this.settingsEnvironment } };
  }

  public hide(text: string): string {
    return Object.isNull(this.mask) ? text : this.mask.hide(text);
  }
}
