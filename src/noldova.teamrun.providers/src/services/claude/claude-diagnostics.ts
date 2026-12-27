/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { type ILog, TurnResult } from "@noldova/teamrun.core";
import { ObservedSettings } from "@noldova/teamrun.protocol";

import { ProviderRefusedException } from "../../exceptions/provider-refused.exception.js";
import type { IStreamHold } from "../../interfaces/i-stream-hold.js";
import type { ClaudeOutputScope } from "../../models/claude-output-scope.js";
import type { SecretMask } from "../../models/secret-mask.js";
import { Resources } from "../../resources.js";
import { FailureDescriber } from "../failure-describer.js";

export class ClaudeDiagnostics implements ILog, IStreamHold {
  readonly #log: ILog | null;
  readonly #masks: SecretMask[] = [];
  readonly #outputs: WeakMap<symbol, Map<string, string>> = new WeakMap();

  public constructor(log: ILog | null = null) {
    this.#log = log;
  }

  public static of(log: ILog | null): ClaudeDiagnostics {
    return log instanceof ClaudeDiagnostics ? log : new ClaudeDiagnostics(log);
  }

  public keep(mask: SecretMask): void {
    const kept = this.#masks.find(t => t.matches(mask));
    if (Object.isUndefined(kept))
      this.#masks.push(mask);
    else if (mask.shortestPiece < kept.shortestPiece)
      this.#masks.splice(this.#masks.indexOf(kept), 1, mask);
  }

  public hide(text: string): string {
    let shown = text;
    for (const mask of this.#masks)
      shown = mask.hide(shown);
    return shown;
  }

  public get isHiding(): boolean {
    return this.#masks.length > 0;
  }

  public holdBack(text: string, final: boolean = false): string {
    return this.hide(final ? text : text.slice(0, this.shownLength(text)));
  }

  public outputOf(taskId: string, text: string, scope: ClaudeOutputScope): string {
    const outputs = this.#outputsOf(scope);
    const held = outputs.get(taskId);
    const combined = `${Object.isUndefined(held) ? String.empty : held}${text}`;
    const shown = this.shownLength(combined);
    if (shown < combined.length)
      outputs.set(taskId, combined.slice(shown));
    else
      outputs.delete(taskId);
    return this.hide(combined.slice(0, shown));
  }

  public endOutput(taskId: string, scope: ClaudeOutputScope): string {
    const outputs = this.#outputsOf(scope);
    const held = outputs.get(taskId);
    outputs.delete(taskId);
    return Object.isUndefined(held) ? String.empty : this.hide(held);
  }

  public isClean(text: string): boolean {
    return this.hide(text) === text;
  }

  public hideOrNull(text: string | null): string | null {
    return Object.isNull(text) ? null : this.hide(text);
  }

  public hideObserved(observed: ObservedSettings): ObservedSettings {
    return new ObservedSettings(this.hideOrNull(observed.kind), this.hideOrNull(observed.model), this.hideOrNull(observed.effort),
      this.hideOrNull(observed.harnessVersion), observed.unavailableModel, this.hideOrNull(observed.speed), this.hideOrNull(observed.speedUnavailable));
  }

  public hideResult(result: TurnResult): TurnResult {
    return new TurnResult(result.outcome, result.nativeSessionId, this.hideObserved(result.observed), this.hideOrNull(result.error), result.nativeTurnId,
      result.action, result.limit, result.code, result.isSent, result.isSessionUnopened);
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

  public hideReport(report: JsonObject | null): JsonObject | null {
    return Object.isNull(report) ? null : Object.fromEntries(Object.entries(report).map(([name, item]) => [this.hide(name), this.hideValue(item)]));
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

  #outputsOf(scope: ClaudeOutputScope): Map<string, string> {
    let outputs = this.#outputs.get(scope.key);
    if (Object.isUndefined(outputs)) {
      outputs = new Map();
      this.#outputs.set(scope.key, outputs);
    }
    return outputs;
  }

  private shownLength(text: string): number {
    const run = ClaudeDiagnostics.trailingRunOf(text);
    let shown = text.length;
    for (const mask of this.#masks)
      shown = Math.min(shown, text.length - Math.min(run, Math.max(mask.headAtEnd(text), mask.shortestPiece - 1)));
    for (const mask of this.#masks)
      for (const start of mask.startsOf(text))
        if (start < shown && shown < start + mask.secretLength)
          shown = start + mask.secretLength;
    return shown;
  }

  private static trailingRunOf(text: string): number {
    let start = text.length;
    while (start > 0 && !Resources.secretMaskRunBreak.test(text.charAt(start - 1)))
      start--;
    return text.length - start;
  }
}
