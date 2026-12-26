/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ReplyInProgressException, Resources } from "@noldova/teamrun.core";
import { Chat, ErrorCode } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

@TestClass
export class ReplyInProgressExceptionTests {
  @TestMethod
  public saysWhichChatsReplyHasNotEnded(): void {
    const chat = new Chat("c1", null, "Release notes", "t", "t");
    const exception = new ReplyInProgressException(chat);

    Assert.isInstanceOf(exception, ServiceException);
    Assert.areEqual("ServiceException", exception.name);
    Assert.areEqual(ErrorCode.Conflict, exception.info.name);
    Assert.areEqual(Resources.formatReplyInProgress("Release notes"), exception.message);
    Assert.areEqual("c1", exception.info.arguments.join());
  }
}
