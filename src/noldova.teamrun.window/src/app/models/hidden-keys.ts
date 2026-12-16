/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { type Approval, ApprovalKind, ApprovalStatus, type Message, type PermissionDetail, PermissionPayload, Resources as ProtocolResources }
  from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { UnseenCharacters } from "./unseen-characters";

export class HiddenKeys {
  public static wordsOf(approval: Approval, nameOf: (terminalId: string) => string | null): string | null {
    if (approval.status === ApprovalStatus.Pending)
      return null;
    if (approval.kind === ApprovalKind.Permission)
      return HiddenKeys.permissionWordsOf(PermissionPayload.fromJson(approval.payload));
    const terminalId = HiddenKeys.terminalIdIn(approval.payload);
    return Object.isNull(terminalId) ? null : HiddenKeys.wordsFor(nameOf(terminalId));
  }

  public static nameIn(messages: readonly Message[], terminalId: string): string | null {
    const details = messages.toSorted((a, b) => b.sequence - a.sequence).flatMap(t => t.details.toReversed());
    const titles = details.map(t => HiddenKeys.isObject(t.payload) && t.payload[Resources.stepTerminalIdField] === terminalId
      ? t.payload[Resources.stepTerminalTitleField] : null);
    return titles.filter(t => Object.isString(t)).find(t => !String.isNullOrWhitespace(t)) ?? null;
  }

  public static isKeys(detail: PermissionDetail): boolean {
    return detail.label === Resources.terminalKeysLabel && Object.isNull(detail.value);
  }

  private static permissionWordsOf(payload: PermissionPayload): string | null {
    const isHidden = payload.module === Resources.terminalModule && payload.details.some(t => HiddenKeys.isKeys(t));
    return isHidden ? HiddenKeys.wordsFor(payload.details.find(t => t.label === Resources.terminalNameLabel)?.value ?? null) : null;
  }

  private static wordsFor(name: string | null): string {
    return Resources.formatKeysHidden(Object.isNull(name) || String.isNullOrWhitespace(name) ? null : UnseenCharacters.escapeName(name));
  }

  private static terminalIdIn(value: JsonValue): string | null {
    if (!HiddenKeys.isObject(value))
      return null;
    const terminalId = value[Resources.approvalTerminalIdField];
    if (Object.isString(terminalId) && value[Resources.approvalKeysField] === ProtocolResources.maskedText)
      return terminalId;
    return Object.values(value).map(t => HiddenKeys.terminalIdIn(t)).find(t => !Object.isNull(t)) ?? null;
  }

  private static isObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
