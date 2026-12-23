/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { Message, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class StoppedReplies {
  public static answerOf(result: JsonValue): JsonObject {
    const replies = JsonReader.fromValue({ [Resources.stoppedField]: result }).readObjectArray(Resources.stoppedField).map(t => Message.fromJson(t.toJson()));
    return {
      [Resources.stoppedField]: replies.filter(t => t.status === MessageStatus.Cancelled).map(t => StoppedReplies.nameOf(t)),
      [Resources.helpersStoppedField]: replies.filter(t => t.status !== MessageStatus.Cancelled).map(t => StoppedReplies.nameOf(t))
    };
  }

  private static nameOf(reply: Message): JsonObject {
    return { [Resources.idField]: reply.id, [Resources.teammateIdField]: reply.teammateId, [ProtocolResources.teammateNameField]: reply.teammateName };
  }
}
