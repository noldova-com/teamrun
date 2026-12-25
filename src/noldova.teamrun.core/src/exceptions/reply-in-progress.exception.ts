/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ServiceException } from "@noldova/teamrun.services";
import { type Chat, ErrorCode } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class ReplyInProgressException extends ServiceException {
  public constructor(chat: Chat) {
    super(ErrorCode.Conflict, Resources.formatReplyInProgress(chat.title), [chat.id]);
  }
}
