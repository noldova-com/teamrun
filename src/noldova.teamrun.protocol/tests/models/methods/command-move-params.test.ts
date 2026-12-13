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
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CommandMoveParams, ReportCommandMoveParams } from "@noldova/teamrun.protocol";

@TestClass
export class CommandMoveParamsTests {
  @TestMethod
  public roundTripsAReplysCommandAndAReportsReplyThroughJson(): void {
    const command = new CommandMoveParams("m1", 0);
    const report = new ReportCommandMoveParams("token-1", "t2", "c1");

    Assert.areEqual(JSON.stringify({ messageId: "m1", sequence: 0 }), JSON.stringify(command.toJson()));
    Assert.areEqual(JSON.stringify(command.toJson()), JSON.stringify(CommandMoveParams.fromJson(command.toJson()).toJson()));
    Assert.areEqual(JSON.stringify({ senderToken: "token-1", reportId: "t2", chatId: "c1" }), JSON.stringify(report.toJson()));
    Assert.areEqual(JSON.stringify(report.toJson()), JSON.stringify(ReportCommandMoveParams.fromJson(report.toJson()).toJson()));
  }

  @TestMethod
  public refusesABlankIdOrABadSequenceAndReportsAMalformedFieldAtItsPath(): void {
    Assert.throws(() => new CommandMoveParams(" ", 1), ArgumentException);
    Assert.throws(() => new CommandMoveParams("m1", -1), ArgumentOutOfRangeException);
    Assert.throws(() => new CommandMoveParams("m1", 1.5), ArgumentOutOfRangeException);
    Assert.throws(() => new ReportCommandMoveParams(" ", "t2", "c1"), ArgumentException);
    Assert.throws(() => new ReportCommandMoveParams("token-1", " ", "c1"), ArgumentException);
    Assert.throws(() => new ReportCommandMoveParams("token-1", "t2", " "), ArgumentException);
    Assert.areEqual("$.sequence", Assert.throws(() => CommandMoveParams.fromJson({ messageId: "m1" }), JsonException).path);
    Assert.areEqual("$.messageId", Assert.throws(() => CommandMoveParams.fromJson({ messageId: "", sequence: 1 }), JsonException).path);
    Assert.areEqual("$.chatId", Assert.throws(() => ReportCommandMoveParams.fromJson({ senderToken: "token-1", reportId: "t2" }), JsonException).path);
  }
}
