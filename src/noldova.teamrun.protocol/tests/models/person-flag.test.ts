/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { PersonFlag, PersonFlagAddParams, PersonFlagIdParams, PersonFlagList, PersonFlagRemoveParams, PersonFlagsPayload } from "@noldova/teamrun.protocol";

@TestClass
export class PersonFlagTests {
  private static readonly flag: PersonFlag = new PersonFlag("f1", "c1", "t1", "m1", 3, "Which name do you prefer?", "2026-12-14T08:00:00.000Z");

  @TestMethod
  public roundTripsAFlagAndItsListsThroughJson(): void {
    const own = new PersonFlag("f2", "c1", null, "m2", 3, "Look at the two pictures", "2026-12-14T09:00:00.000Z");
    const list = new PersonFlagList([PersonFlagTests.flag, own]);
    const payload = new PersonFlagsPayload("c1", [PersonFlagTests.flag, own]);

    Assert.areEqual(JSON.stringify({ id: "f1", chatId: "c1", teammateId: "t1", messageId: "m1", messageSequence: 3,
      line: "Which name do you prefer?", createdAt: "2026-12-14T08:00:00.000Z" }), JSON.stringify(PersonFlag.fromJson(PersonFlagTests.flag.toJson()).toJson()));
    Assert.areEqual(JSON.stringify(list.toJson()), JSON.stringify(PersonFlagList.fromJson(list.toJson()).toJson()));
    Assert.areEqual(JSON.stringify(payload.toJson()), JSON.stringify(PersonFlagsPayload.fromJson(payload.toJson()).toJson()));
    Assert.isNull(PersonFlagList.fromJson(list.toJson()).flags[1]?.teammateId);
    Assert.areEqual("$.flags.0.chatId", Assert.throws(() => PersonFlagList.fromJson({ flags: [{ id: "f1" }] }), JsonException).path);
  }

  @TestMethod
  public roundTripsTheParameters(): void {
    const add = new PersonFlagAddParams("token-1", "Which name do you prefer?");
    const remove = new PersonFlagRemoveParams("token-1", "f1");
    const done = new PersonFlagIdParams("f1");

    Assert.areEqual(JSON.stringify({ senderToken: "token-1", line: "Which name do you prefer?" }), JSON.stringify(PersonFlagAddParams.fromJson(add.toJson()).toJson()));
    Assert.areEqual(JSON.stringify({ senderToken: "token-1", flagId: "f1" }), JSON.stringify(PersonFlagRemoveParams.fromJson(remove.toJson()).toJson()));
    Assert.areEqual(JSON.stringify({ flagId: "f1" }), JSON.stringify(PersonFlagIdParams.fromJson(done.toJson()).toJson()));
  }

  @TestMethod
  @TestData("")
  @TestData("First\nsecond")
  @TestData("First\r")
  @TestData("First\u2028second")
  public refusesALineThatIsNotOneLine(line: string): void {
    Assert.throws(() => new PersonFlag("f1", "c1", null, "m1", 3, line, "now"), ArgumentException);
    Assert.throws(() => new PersonFlagAddParams("token-1", line), ArgumentException);
  }

  @TestMethod
  public refusesATooLongLineABlankValueAndAnotherChatsFlag(): void {
    PersonFlag.requireLine("a".repeat(200));
    Assert.throws(() => PersonFlag.requireLine("a".repeat(201)), ArgumentException);
    Assert.throws(() => new PersonFlag(" ", "c1", null, "m1", 3, "Look", "now"), ArgumentException);
    Assert.throws(() => new PersonFlag("f1", " ", null, "m1", 3, "Look", "now"), ArgumentException);
    Assert.throws(() => new PersonFlag("f1", "c1", " ", "m1", 3, "Look", "now"), ArgumentException);
    Assert.throws(() => new PersonFlag("f1", "c1", null, " ", 3, "Look", "now"), ArgumentException);
    Assert.throws(() => new PersonFlag("f1", "c1", null, "m1", 3, "Look", " "), ArgumentException);
    Assert.throws(() => new PersonFlag("f1", "c1", null, "m1", -1, "Look", "now"), ArgumentOutOfRangeException);
    Assert.throws(() => new PersonFlag("f1", "c1", null, "m1", 1.5, "Look", "now"), ArgumentOutOfRangeException);
    Assert.throws(() => new PersonFlagAddParams(" ", "Look"), ArgumentException);
    Assert.throws(() => new PersonFlagRemoveParams("token-1", " "), ArgumentException);
    Assert.throws(() => new PersonFlagIdParams(" "), ArgumentException);
    Assert.throws(() => new PersonFlagsPayload(" ", []), ArgumentException);
    Assert.throws(() => new PersonFlagsPayload("c2", [PersonFlagTests.flag]), ArgumentException);
  }
}
