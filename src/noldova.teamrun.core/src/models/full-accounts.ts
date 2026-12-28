/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Resources as ProtocolResources, WrittenTime } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { TimedText } from "./timed-text.js";

export class FullAccounts {
  public readonly title: string;
  public readonly back: TimedText | null;

  public constructor(title: string, back: TimedText | null) {
    this.title = title;
    this.back = back;
  }

  public static of(names: readonly string[], kind: string | null, resetsAt: string | null, now: Date): FullAccounts {
    const title = Object.isNull(kind) ? Resources.formatAccountsFull(names) : Resources.formatAllAccountsFull(kind);
    if (Object.isNull(resetsAt))
      return new FullAccounts(title, null);
    const time = Resources.formatSustainResetTime(resetsAt, now);
    return new FullAccounts(title, TimedText.endingWith(Resources.formatAccountsBack(names.length === 1, time), time, resetsAt));
  }

  public static ofPayload(payload: JsonValue): FullAccounts | null {
    const full = FullAccounts.isObject(payload) ? payload[Resources.accountsFullField] ?? null : null;
    if (!FullAccounts.isObject(full))
      return null;
    const [title, text] = [full[Resources.accountsFullTitleField], full[ProtocolResources.textField]];
    return !Object.isString(title) ? null : new FullAccounts(title, Object.isString(text) ? new TimedText(text, WrittenTime.ofPayload(full)) : null);
  }

  public get backAt(): string | null {
    return this.back?.times[0]?.at ?? null;
  }

  public toJson(): JsonObject {
    return { [Resources.accountsFullTitleField]: this.title, ...Object.isNull(this.back) ? {}
      : { [ProtocolResources.textField]: this.back.text, [ProtocolResources.timesField]: this.back.times.map(t => t.toJson()) } };
  }

  private static isObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
