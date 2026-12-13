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
  public givesItsValueOnceAndHidesItFromJsonAndInspection(): void {
    const secret = new ProcessSecret("sk-hidden");
    const shown = `${JSON.stringify({ secret })}${inspect(secret)}${inspect({ secret })}`;

    const first = secret.take();
    const second = secret.take();

    Assert.areEqual("sk-hidden", first);
    Assert.isNull(second);
    Assert.isTrue(secret.isSpent);
    Assert.areEqual(JSON.stringify({ secret: "[secret]" }), JSON.stringify({ secret }));
    Assert.areEqual("[secret]", inspect(secret));
    Assert.isFalse(shown.includes("sk-hidden"));
  }

  @TestMethod
  public keepsItsValueOutOfACopyAndOfADeepInspectionOfItOrItsClassWhileUnspent(): void {
    const secret = new ProcessSecret("sk-vaulted");
    const deep = { customInspect: false, showHidden: true, depth: Infinity };
    const shown = `${inspect(secret, deep)}${inspect({ ...secret }, deep)}${inspect(ProcessSecret, deep)}`;

    const copied = Object.getOwnPropertyNames({ ...secret });

    Assert.isFalse(shown.includes("sk-vaulted"));
    Assert.areEqual(0, copied.length);
    Assert.areEqual(0, Object.getOwnPropertyNames(secret).length);
    Assert.areEqual("sk-vaulted", secret.take());
  }

  @TestMethod
  public givesNothingOnceRevoked(): void {
    const secret = new ProcessSecret("sk-revoked");

    secret.revoke();

    Assert.isTrue(secret.isSpent);
    Assert.isNull(secret.take());
  }

  @TestMethod
  public refusesABlankValueAndOneWithALineBreakOrANullCharacter(): void {
    for (const value of ["", "  ", "sk\nmore", "sk\rmore", "sk\0more"])
      Assert.areEqual("value", Assert.throws(() => new ProcessSecret(value), ArgumentException).parameterName, JSON.stringify(value));
  }
}
