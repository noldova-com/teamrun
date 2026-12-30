/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CheckCandidate, PrivateFolder, WorkCheckOptions } from "@noldova/teamrun.protocol";

@TestClass
export class WorkCheckOptionsTests {
  @TestMethod
  public roundTripsThroughJsonAndRefusesABlankId(): void {
    const json = {
      messageId: "m1", refusal: "It is private.",
      candidates: [{ teammateId: "t1", name: "Ada", provider: "Codex", isSameProvider: true, providerId: "p1", model: null }],
      commands: ["npm run build", "npm test"], commandsKey: "k1", isTrusted: true,
      goneFolders: [{ folder: "/work/shop", place: "/work/shop", entries: ["/work/shop"] }]
    };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(WorkCheckOptions.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(new WorkCheckOptions("m1", "It is private.",
      [new CheckCandidate("t1", "Ada", "Codex", true, "p1", null)],
      ["npm run build", "npm test"], "k1", true, [new PrivateFolder("/work/shop", "/work/shop", ["/work/shop"])]).toJson()));
    Assert.areEqual(0, new WorkCheckOptions("m1", null, [], [], "", false).goneFolders.length);
    Assert.areEqual("messageId", Assert.throws(() => new WorkCheckOptions(" ", null, [], [], "", false), ArgumentException).parameterName);
    Assert.throws(() => WorkCheckOptions.fromJson({ ...json, commands: "npm test" }), JsonException);
  }
}
