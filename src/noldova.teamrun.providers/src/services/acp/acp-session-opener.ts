/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import type { ITurnListener } from "@noldova/teamrun.core";

import { AcpRequestException } from "../../exceptions/acp-request.exception.js";
import { SessionUnopenedException } from "../../exceptions/session-unopened.exception.js";
import { AcpSession } from "../../models/acp-session.js";
import { Resources } from "../../resources.js";
import { FailureDescriber } from "../failure-describer.js";
import { SessionLoss } from "../session-loss.js";
import type { AcpClient } from "./acp-client.js";

export class AcpSessionOpener {
  public static async open(client: AcpClient, params: Record<string, JsonValue>, resumeId: string | null, listener: ITurnListener,
    signal: AbortSignal, timeout: number, reopen: (failure: unknown) => Promise<AcpClient>, resume: boolean = false, startsNew: boolean = true): Promise<AcpSession | null> {
    if (Object.isNull(resumeId))
      return startsNew ? AcpSessionOpener.startAsync(client, params, timeout) : null;
    const method = resume ? Resources.acpSessionResume : Resources.acpSessionLoad;
    let current = client;
    for (let isTried = false; ; isTried = true) {
      try {
        const loaded = await current.request(method, { ...params, [Resources.sessionIdField]: resumeId }, timeout);
        return new AcpSession(resumeId, true, JsonReader.fromValue(loaded));
      }
      catch (error) {
        if (signal.aborted)
          throw error;
        const reason = FailureDescriber.describe(error);
        if (error instanceof AcpRequestException && (error.code === Resources.acpResourceNotFoundCode || SessionLoss.isSaidIn(reason))) {
          if (!startsNew)
            return null;
          await new SessionLoss(resumeId, reason).tellAsync(listener);
          return AcpSessionOpener.startAsync(current, params, timeout);
        }
        if (isTried)
          throw new SessionUnopenedException(error);
        current = await reopen(error);
      }
    }
  }

  private static async startAsync(client: AcpClient, params: Record<string, JsonValue>, timeout: number): Promise<AcpSession> {
    const started = JsonReader.fromValue(await client.request(Resources.acpSessionNew, params, timeout));
    return new AcpSession(started.readNonBlankString(Resources.sessionIdField), false, started);
  }
}
