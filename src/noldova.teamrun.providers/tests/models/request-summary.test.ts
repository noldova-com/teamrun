/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { RequestSummary } from "@noldova/teamrun.providers";

@TestClass
export class RequestSummaryTests {
  @TestMethod
  public isNeverWholeOnceItsTextWasCut(): void {
    const summaries = [new RequestSummary("a".repeat(500), true), new RequestSummary("a".repeat(501), true), new RequestSummary("a", false)];

    Assert.areEqual(JSON.stringify([[500, true], [500, false], [1, false]]), JSON.stringify(summaries.map(t => [t.text.length, t.isWhole])));
  }

  @TestMethod
  public holdsATargetWholeOnlyWhenTheInputHasNothingElse(): void {
    const command = "npm  test\u202e\nnpm run lint ";
    const whole = RequestSummary.ofTarget("Bash", command, { command });
    const others = [{ command, timeout: 5 }, { command: "ls" }, [command], null, "ls", {}].map(t => RequestSummary.ofTarget("Bash", command, t).isWhole);

    Assert.areEqual(`Bash: ${command}`, whole.text);
    Assert.isTrue(whole.isWhole);
    Assert.isFalse(others.some(t => t), JSON.stringify(others));
    Assert.areEqual(JSON.stringify([true, false, false]), JSON.stringify([{}, { a: 1 }, null].map(t => RequestSummary.holdsAll(t, null))));
  }

  @TestMethod
  public holdsAListOfInputsWholeOnlyWhenItShowsEveryValueUncutAndUnmistakably(): void {
    const isWhole = (input: object, isSecret: boolean = false): boolean => RequestSummary.ofInputs("save", JsonReader.fromValue(input), isSecret).isWhole;
    const listed = RequestSummary.ofInputs("save", JsonReader.fromValue({ title: "Trail\nnotes", pin: true, range: { from: 1 } }), false);

    Assert.areEqual("save (title: Trail\nnotes, pin: true, range: {\"from\":1})", listed.text);
    Assert.isTrue(listed.isWhole);
    Assert.areEqual("save", RequestSummary.ofInputs("save", JsonReader.fromValue({}), true).text);
    Assert.areEqual(JSON.stringify([true, true, true, false, false, false, false, false]), JSON.stringify([isWhole({}), isWhole({}, true),
      isWhole({ a: "x".repeat(200) }), isWhole({ a: "x".repeat(201), b: 1 }), isWhole({ a: 1, b: 2, c: 3, d: 4, e: 5 }), isWhole({ a: "1, b: 2" }),
      isWhole({ "a, b": 1 }), isWhole({ text: "x" }, true)]));
  }
}
