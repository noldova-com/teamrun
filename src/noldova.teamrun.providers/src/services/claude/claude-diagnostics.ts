/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ILog } from "@noldova/teamrun.core";

import { ProviderRefusedException } from "../../exceptions/provider-refused.exception.js";
import type { ClaudeKeyHandoff } from "../../models/claude-key-handoff.js";
import type { SecretMask } from "../../models/secret-mask.js";
import { FailureDescriber } from "../failure-describer.js";

export class ClaudeDiagnostics implements ILog {
  readonly #log: ILog | null;
  readonly #masks: SecretMask[] = [];

  public constructor(log: ILog | null = null) {
    this.#log = log;
  }

  public static of(log: ILog | null): ClaudeDiagnostics {
    return log instanceof ClaudeDiagnostics ? log : new ClaudeDiagnostics(log);
  }

  public keep(handoff: ClaudeKeyHandoff): void {
    const mask = handoff.mask;
    if (!Object.isNull(mask) && !this.#masks.some(t => t.matches(mask)))
      this.#masks.push(mask);
  }

  public hide(text: string): string {
    let shown = text;
    for (const mask of this.#masks)
      shown = mask.hide(shown);
    return shown;
  }

  public describe(error: unknown): string {
    return this.hide(FailureDescriber.describe(error));
  }

  public hiddenFailure(error: unknown): unknown {
    const description = FailureDescriber.describe(error);
    const hidden = this.hide(description);
    return hidden === description ? error : new ProviderRefusedException(hidden);
  }

  public write(message: string): void {
    this.#log?.write(this.hide(message));
  }
}
