/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { ConversationHistorySource } from "./conversation-history-source";

export class StepTextCandidate {
  public constructor(public readonly source: ConversationHistorySource, public readonly message: Message, public readonly isInView: boolean,
    public readonly distance: number) {
  }
}
