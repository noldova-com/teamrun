/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { TeammateIssue, TeammateIssueList, UnreadCommits } from "@noldova/teamrun.protocol";

@TestClass
export class TeammateIssueListTests {
  @TestMethod
  public readsBackWhatItWrites(): void {
    const list = new TeammateIssueList([new TeammateIssue("t1", "github.com", "noldova-com/app", 12, "2026-12-26T08:00:00.000Z", "2026-12-26T09:00:00.000Z")],
      [new UnreadCommits("t1", "github.com", "noldova-com/app", "/work/app")]);

    Assert.areEqual(JSON.stringify(list.toJson()), JSON.stringify(TeammateIssueList.fromJson(list.toJson()).toJson()));
    Assert.areEqual("t1 github.com noldova-com/app /work/app", TeammateIssueList.fromJson(list.toJson()).unreadCommits.map(t => `${t.teammateId} ${t.host} ${t.path} ${t.folder}`).join());
    Assert.areEqual(0, new TeammateIssueList([]).unreadCommits.length);
    Assert.throws(() => TeammateIssueList.fromJson({}), JsonException);
  }
}
