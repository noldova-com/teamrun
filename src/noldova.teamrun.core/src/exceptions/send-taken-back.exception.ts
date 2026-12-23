/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ServiceException } from "@noldova/teamrun.services";
import { ErrorCode } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class SendTakenBackException extends ServiceException {
  public constructor(chatId: string) {
    super(ErrorCode.Conflict, Resources.messageTakenBack, [chatId]);
  }
}
