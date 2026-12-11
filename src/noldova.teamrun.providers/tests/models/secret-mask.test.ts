/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SecretMask } from "@noldova/teamrun.providers";

@TestClass
export class SecretMaskTests {
  @TestMethod
  public hidesEveryWholeCopyOfTheSecretAndLeavesTheRestOfTheText(): void {
    const mask = new SecretMask("sk-marker-1234");

    const shown = mask.hide("start sk-marker-1234 middle sk-marker-1234sk-marker-1234 end sk-marker-123");

    Assert.areEqual("start [secret] middle [secret][secret] end sk-marker-123", shown);
  }

  @TestMethod
  public hidesTheSecretAtEitherEndAndLeavesShortOrUnrelatedTextAsItIs(): void {
    const mask = new SecretMask("abc");

    Assert.areEqual("[secret]", mask.hide("abc"));
    Assert.areEqual("[secret]x[secret]", mask.hide("abcxabc"));
    Assert.areEqual("ab", mask.hide("ab"));
    Assert.areEqual("abd bcd", mask.hide("abd bcd"));
    Assert.areEqual("", mask.hide(""));
  }

  @TestMethod
  public refusesABlankSecret(): void {
    Assert.areEqual("value", Assert.throws(() => new SecretMask(" "), ArgumentException).parameterName);
  }
}
