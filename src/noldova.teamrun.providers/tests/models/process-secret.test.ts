/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { inspect } from "node:util";

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProcessSecret } from "@noldova/teamrun.providers";

@TestClass
export class ProcessSecretTests {
  @TestMethod
  public revealsItsValueAndHidesItFromJsonAndInspection(): void {
    const secret = new ProcessSecret("sk-hidden");

    Assert.areEqual("sk-hidden", secret.reveal());
    Assert.areEqual(JSON.stringify({ secret: "[secret]" }), JSON.stringify({ secret }));
    Assert.areEqual("[secret]", inspect(secret));
    Assert.isFalse(`${inspect({ secret })}${JSON.stringify(secret)}`.includes("sk-hidden"));
  }

  @TestMethod
  public refusesABlankValueAndOneWithALineBreakOrANullCharacter(): void {
    for (const value of ["", "  ", "sk\nmore", "sk\rmore", "sk\0more"])
      Assert.areEqual("value", Assert.throws(() => new ProcessSecret(value), ArgumentException).parameterName, JSON.stringify(value));
  }
}
