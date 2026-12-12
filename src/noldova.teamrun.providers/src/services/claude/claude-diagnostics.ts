/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import type { ILog } from "@noldova/teamrun.core";

import { ProviderRefusedException } from "../../exceptions/provider-refused.exception.js";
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

  public keep(mask: SecretMask): void {
    if (!this.#masks.some(t => t.matches(mask)))
      this.#masks.push(mask);
  }

  public hide(text: string): string {
    let shown = text;
    for (const mask of this.#masks)
      shown = mask.hide(shown);
    return shown;
  }

  public hideValue(value: JsonValue): JsonValue {
    if (Object.isString(value))
      return this.hide(value);
    if (Array.isArray(value))
      return value.map(t => this.hideValue(t));
    if (Object.isObject(value))
      return Object.fromEntries(Object.entries(value).map(([name, item]) => [this.hide(name), this.hideValue(item)]));
    return value;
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
