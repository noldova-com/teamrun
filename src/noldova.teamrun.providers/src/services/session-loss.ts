/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { stat } from "node:fs/promises";

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { DetailKind, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { type ITurnListener, TurnDetail } from "@noldova/teamrun.core";

import type { AcpRequestException } from "../exceptions/acp-request.exception.js";
import { Resources } from "../resources.js";

export class SessionLoss {
  private readonly sessionId: string;
  private readonly reason: string;

  public constructor(sessionId: string, reason: string) {
    this.sessionId = sessionId;
    this.reason = reason;
  }

  public static isSaidIn(answer: string, sessionId: string): boolean {
    return SessionLoss.isNamedIn(answer, sessionId) || Resources.exactSessionLossPatterns.some(t => t.test(answer));
  }

  public static isSaidBy(refusal: AcpRequestException, sessionId: string): boolean {
    const { message, code, data } = refusal;
    if (SessionLoss.isSaidIn(message, sessionId))
      return true;
    const missing = code === Resources.acpResourceNotFoundCode ? Resources.acpResourceNotFoundPattern.exec(message) : null;
    const names = [sessionId, Resources.formatAcpSessionResource(sessionId)];
    const named = missing?.groups?.["id"];
    if (!Object.isUndefined(named))
      return names.includes(named);
    if (Object.isString(data))
      return SessionLoss.isNamedIn(data, sessionId);
    if (!SessionLoss.isJsonObject(data))
      return !Object.isNull(missing) && Object.isNull(data);
    return !Object.isNull(missing) && names.some(t => t === data[Resources.sessionIdField] || t === data[Resources.acpUriField])
      || message === Resources.acpPathNotFound && data[Resources.codeField] === Resources.acpPathNotFoundCode
      || Object.values(data).some(t => Object.isString(t) && SessionLoss.isNamedIn(t, sessionId));
  }

  public static canBeJudgedInAsync(folder: string): Promise<boolean> {
    return stat(folder).then(t => t.isDirectory(), () => false);
  }

  private static isJsonObject(value: JsonValue | null): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static isNamedIn(answer: string, sessionId: string): boolean {
    return Resources.namedSessionLossPatterns.some(t => [...answer.matchAll(t)].some(u => u.groups?.["id"] === sessionId));
  }

  public tellAsync(listener: ITurnListener): Promise<void> {
    const payload: JsonObject = { ...Resources.resumeNotePayload, [ProtocolResources.nativeSessionIdField]: this.sessionId };
    return listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatResumeFailed(this.reason), payload, null));
  }
}
