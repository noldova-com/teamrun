/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { DetailKind, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { type ITurnListener, TurnDetail } from "@noldova/teamrun.core";

import { Resources } from "../resources.js";

export class SessionLoss {
  private readonly sessionId: string;
  private readonly reason: string;

  public constructor(sessionId: string, reason: string) {
    this.sessionId = sessionId;
    this.reason = reason;
  }

  public static isSaidIn(answer: string): boolean {
    return Resources.sessionLossPatterns.some(t => t.test(answer));
  }

  public tellAsync(listener: ITurnListener): Promise<void> {
    const payload: JsonObject = { ...Resources.resumeNotePayload, [ProtocolResources.nativeSessionIdField]: this.sessionId };
    return listener.onDetailAsync(new TurnDetail(DetailKind.Note, Resources.formatResumeFailed(this.reason), payload, null));
  }
}
