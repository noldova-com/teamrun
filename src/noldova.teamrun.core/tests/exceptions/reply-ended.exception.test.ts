/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CoreException, ReplyEndedException, Resources } from "@noldova/teamrun.core";

@TestClass
export class ReplyEndedExceptionTests {
  @TestMethod
  public namesItsKindAndTellsAReplysOwnEndFromAStop(): void {
    const exception = new ReplyEndedException();
    const running = new AbortController();
    const ended = new AbortController();
    const stopped = new AbortController();

    ended.abort(exception);
    stopped.abort();

    Assert.isInstanceOf(exception, CoreException);
    Assert.areEqual("ReplyEndedException", exception.name);
    Assert.areEqual(Resources.replyEnded, exception.message);
    Assert.areEqual("false,false,true", [running, ended, stopped].map(t => ReplyEndedException.hasStopped(t.signal)).join(","));
  }
}
