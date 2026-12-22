/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { Message, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class StoppedReplies {
  public static answerOf(result: JsonValue): JsonObject {
    const replies = JsonReader.fromValue({ [Resources.stoppedField]: result }).readObjectArray(Resources.stoppedField).map(t => Message.fromJson(t.toJson()));
    return {
      [Resources.stoppedField]: replies.map(t => ({
        [Resources.idField]: t.id, [Resources.teammateIdField]: t.teammateId, [ProtocolResources.teammateNameField]: t.teammateName
      }))
    };
  }
}
