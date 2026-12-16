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
import { ApprovalInputs } from "./approval-inputs";
import { TerminalName } from "./terminal-name";
import { UnseenCharacters } from "./unseen-characters";

export class HiddenKeys {
  public static wordsOf(approval: Approval, nameOf: (terminalId: string) => string | null): string | null {
    if (approval.status === ApprovalStatus.Pending)
      return null;
    if (approval.kind === ApprovalKind.Permission)
      return HiddenKeys.permissionWordsOf(PermissionPayload.fromJson(approval.payload));
    const terminalId = HiddenKeys.terminalIdOf(approval);
    return Object.isNull(terminalId) ? null : HiddenKeys.wordsFor(nameOf(terminalId));
  }

  public static terminalIdOf(approval: Approval): string | null {
    return approval.status === ApprovalStatus.Pending || approval.kind === ApprovalKind.Permission ? null : HiddenKeys.terminalIdIn(approval.payload);
  }

  public static namesIn(messages: readonly Message[], known: ReadonlyMap<string, TerminalName> = new Map()): ReadonlyMap<string, TerminalName> {
    const names = new Map(known);
    for (const message of messages)
      for (const { payload } of message.details) {
        const step = HiddenKeys.isObject(payload) ? payload : {};
        const terminalId = step[Resources.stepTerminalIdField];
        const title = step[Resources.stepTerminalTitleField];
        if (Object.isString(terminalId) && Object.isString(title) && !String.isNullOrWhitespace(title)
          && message.sequence >= (names.get(terminalId)?.sequence ?? 0))
          names.set(terminalId, new TerminalName(title, message.sequence));
      }
    return names;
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

  private static terminalIdIn(payload: JsonValue): string | null {
    const request = HiddenKeys.isObject(payload) ? payload : {};
    const input = HiddenKeys.decoded(ApprovalInputs.givenIn(request));
    if (!HiddenKeys.isObject(input))
      return null;
    const call = request[Resources.approvalToolCallField] ?? null;
    const name = request[Resources.approvalToolField] ?? (HiddenKeys.isObject(call) ? call[Resources.approvalCallTitleField] : null);
    if (name === Resources.approvalRoutingTool)
      return HiddenKeys.routedIn(input, Resources.approvalRoutingInputs);
    if (!HiddenKeys.isSendKeys(name))
      return null;
    const isDirect = [Resources.approvalTerminalIdField, Resources.approvalKeysField].some(t => Object.hasOwn(input, t));
    return isDirect ? HiddenKeys.hiddenIn(input) : HiddenKeys.routedIn(input, Resources.approvalRoutedInputs);
  }

  private static routedIn(input: JsonObject, inputs: ReadonlyMap<string, string>): string | null {
    const routed = [...inputs].find(([name]) => HiddenKeys.isSendKeys(input[name]));
    return Object.isUndefined(routed) ? null : HiddenKeys.hiddenIn(HiddenKeys.decoded(input[routed[1]] ?? null));
  }

  private static hiddenIn(input: JsonValue): string | null {
    const given = HiddenKeys.isObject(input) ? input : {};
    const terminalId = given[Resources.approvalTerminalIdField];
    return Object.isString(terminalId) && given[Resources.approvalKeysField] === ProtocolResources.maskedText ? terminalId : null;
  }

  private static isSendKeys(name: JsonValue | undefined): boolean {
    return Object.isString(name) && Resources.approvalSendKeysTool.test(name);
  }

  private static decoded(value: JsonValue): JsonValue {
    if (!Object.isString(value))
      return value;
    try {
      const read: JsonValue = JSON.parse(value);
      return HiddenKeys.decoded(read);
    }
    catch {
      return value;
    }
  }

  private static isObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
