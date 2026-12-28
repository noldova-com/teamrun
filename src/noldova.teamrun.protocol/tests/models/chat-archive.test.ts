/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatArchive } from "@noldova/teamrun.protocol";

@TestClass
export class ChatArchiveTests {
  @TestMethod
  public hasNewsOnlyOnceAReplyEndsAfterThePersonLooked(): void {
    const archive = new ChatArchive("t2");
    const news = archive.withReply("t3");
    const seen = news.seen("t4");

    Assert.areEqual(archive, archive.withReply("t2"));
    Assert.areEqual(JSON.stringify({ at: "t2", seenAt: "t2", hasNews: true }), JSON.stringify(news.toJson()));
    Assert.areEqual(news, news.withReply("t9"));
    Assert.areEqual(JSON.stringify({ at: "t2", seenAt: "t4", hasNews: false }), JSON.stringify(seen.toJson()));
    Assert.areEqual(seen, seen.withReply("t3"));
    Assert.throws(() => new ChatArchive(" "), ArgumentException);
    Assert.throws(() => new ChatArchive("t2", " "), ArgumentException);
  }
}
