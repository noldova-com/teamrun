/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import {
  Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, Message, MessageAuthor, type MessageDetail, MessageStatus,
  ObservedSettings,
  Provenance, RequestedSettings
} from "@noldova/teamrun.protocol";
import { WireContent } from "@noldova/teamrun.runtime";

export class WireItems {
  public static approval(payload: JsonValue, id: string = "a1"): Approval {
    return new Approval(id, "m1", ApprovalKind.FileChange, "Write", "Write a.txt", payload,
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)], ApprovalStatus.Pending, null, "t", null);
  }

  public static message(sequence: number, details: readonly MessageDetail[]): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new Message(`m${sequence}`, "c1", sequence, MessageAuthor.Provider, null, MessageStatus.Completed, details, provenance, "t", "t", "t");
  }

  public static eventOf(payload: JsonValue): JsonObject {
    const event = WireContent.eventOf(WireItems.approval(payload).toJson());
    return WireItems.isObject(event) ? event : {};
  }

  public static fieldOf(value: JsonValue | undefined, field: string): JsonValue | undefined {
    return WireItems.isObject(value) ? value[field] : undefined;
  }

  public static isAt(value: JsonValue, segments: readonly (string | number)[]): boolean {
    const [first, ...rest] = segments;
    if (Object.isUndefined(first))
      return true;
    const entry = Array.isArray(value) && Object.isNumber(first) ? value[first] : WireItems.isObject(value) && Object.isString(first) ? value[first] : undefined;
    return !Object.isUndefined(entry) && WireItems.isAt(entry, rest);
  }

  public static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
