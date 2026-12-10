/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, SecretMask } from "@noldova/teamrun.core";

@TestClass
export class SecretMaskTests {
  @TestMethod
  public replacesEachSecretWhereverItAppearsInTextObjectsAndListsAndLeavesTheRestAsItIs(): void {
    const mask = new SecretMask(["hunter2", "", "s3cret"]);

    Assert.areEqual(JSON.stringify([
      ["hunter2", "s3cret"],
      `Type ${Resources.maskedSecret} then ${Resources.maskedSecret}`,
      { text: Resources.maskedSecret, keys: [`a${Resources.maskedSecret}b`, 3, null, true], nested: { value: Resources.maskedSecret } }
    ]), JSON.stringify([
      mask.secrets,
      mask.text("Type hunter2 then s3cret"),
      mask.object({ text: "hunter2", keys: ["as3cretb", 3, null, true], nested: { value: "hunter2" } })
    ]));
  }

  @TestMethod
  public leavesEverythingAsItIsWithoutASecret(): void {
    const mask = new SecretMask([""]);

    Assert.areEqual(JSON.stringify(["plain", { text: "plain" }, 7]), JSON.stringify([mask.text("plain"), mask.object({ text: "plain" }), mask.value(7)]));
  }
}
