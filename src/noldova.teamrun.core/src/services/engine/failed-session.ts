/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, type Message, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { StoredValues } from "../messages/stored-values.js";

export class FailedSession {
  public static of(reply: Message): string | null {
    const unopened = StoredValues.fieldOf(reply.details.findLast(t => t.kind === DetailKind.Error)?.payload, ProtocolResources.nativeSessionIdField);
    return reply.provenance?.nativeSessionId ?? (Object.isString(unopened) ? unopened : null);
  }
}
