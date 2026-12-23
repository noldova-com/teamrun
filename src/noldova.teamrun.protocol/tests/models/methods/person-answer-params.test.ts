/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PersonAnswerParams } from "@noldova/teamrun.protocol";

@TestClass
export class PersonAnswerParamsTests {
  @TestMethod
  public roundTripsATurnsAnswerWordForWordThroughJson(): void {
    const params = PersonAnswerParams.fromJson(new PersonAnswerParams("token-1", "**Yes**,\n\nshort.").toJson());

    Assert.areEqual(JSON.stringify({ senderToken: "token-1", text: "**Yes**,\n\nshort." }), JSON.stringify(params.toJson()));
  }

  @TestMethod
  public refusesABlankTokenOrAnswer(): void {
    Assert.throws(() => new PersonAnswerParams(" ", "Yes."), ArgumentException);
    Assert.throws(() => new PersonAnswerParams("token-1", " "), ArgumentException);
    Assert.areEqual("$.text", Assert.throws(() => PersonAnswerParams.fromJson({ senderToken: "token-1" }), JsonException).path);
  }
}
