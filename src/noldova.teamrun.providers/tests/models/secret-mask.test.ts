/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { RemovedApiKeyDigest } from "@noldova/teamrun.core";
import { ApiKeyVendor } from "@noldova/teamrun.protocol";
import { SecretMask } from "@noldova/teamrun.providers";

@TestClass
export class SecretMaskTests {
  @TestMethod
  public hidesEveryWholeCopyOfTheSecretAndLeavesTheRestOfTheText(): void {
    const mask = new SecretMask("sk-marker-1234");

    const shown = mask.hide("start sk-marker-1234 middle sk-marker-1234sk-marker-1234 end sk-marker-12 and more");

    Assert.areEqual("start [secret] middle [secret][secret] end sk-marker-12 and more", shown);
  }

  @TestMethod
  public hidesTheSecretAtEitherEndAndLeavesShortOrUnrelatedTextAsItIs(): void {
    const mask = new SecretMask("abc");

    Assert.areEqual("[secret]", mask.hide("abc"));
    Assert.areEqual("[secret]x[secret]", mask.hide("abcxabc"));
    Assert.areEqual("a", mask.hide("a"));
    Assert.areEqual("abd bcd", mask.hide("abd bcd"));
    Assert.areEqual("", mask.hide(""));
  }

  @TestMethod
  public hidesAPieceOfTheSecretAtTheTextsEndOrStartOnlyFromItsShortestPieceOn(): void {
    const secret = "sk-ant-api03-placeholder0123456789abcdefghijklmnopqrstuvwxyz";
    const mask = new SecretMask(secret);
    const short = new SecretMask("sk-short-1");

    Assert.areEqual(24, mask.shortestPiece);
    Assert.areEqual(secret.length, mask.secretLength);
    Assert.areEqual(5, short.shortestPiece);
    Assert.areEqual("cut [secret]", mask.hide(`cut ${secret.slice(0, 30)}`));
    Assert.areEqual("[secret] goes on", mask.hide(`${secret.slice(20)} goes on`));
    Assert.areEqual(`cut ${secret.slice(0, 23)}`, mask.hide(`cut ${secret.slice(0, 23)}`));
    Assert.areEqual(`${secret.slice(-23)} goes on`, mask.hide(`${secret.slice(-23)} goes on`));
    Assert.areEqual("[secret] and [secret] and [secret]", mask.hide(`${secret.slice(10)} and ${secret} and ${secret.slice(0, 40)}`));
    Assert.areEqual(JSON.stringify([2, 2 + secret.length]), JSON.stringify(mask.startsOf(`a ${secret}${secret}`)));
    Assert.areEqual(0, mask.startsOf("short").length);
    Assert.areEqual(30, mask.headAtEnd(`x${secret.slice(0, 30)}`));
    Assert.areEqual(0, mask.headAtEnd(`${secret.slice(0, 30)}x`));
    Assert.areEqual(31, mask.tailAtStart(`${secret.slice(-31)}x`));
    Assert.areEqual(0, mask.tailAtStart(`x${secret.slice(-31)}`));
  }

  @TestMethod
  public hidesARemovedKeyFromItsDigestWhereverItIsWholeButNoCutOffPieceOfIt(): void {
    const secret = "sk-ant-api03-placeholder0123456789abcdefghijklmnopqrstuvwxyz";
    const mask = new SecretMask(RemovedApiKeyDigest.of(ApiKeyVendor.Anthropic, secret, "2026-12-12T00:00:00.000Z"));

    Assert.isTrue(mask.matches(new SecretMask(secret)));
    Assert.areEqual(secret.length, mask.shortestPiece);
    Assert.areEqual(secret.length, mask.secretLength);
    Assert.areEqual("a [secret] b [secret][secret] c", mask.hide(`a ${secret} b ${secret}${secret} c`));
    Assert.areEqual(`cut ${secret.slice(0, secret.length - 1)}`, mask.hide(`cut ${secret.slice(0, secret.length - 1)}`));
    Assert.areEqual(`${secret.slice(1)} goes on`, mask.hide(`${secret.slice(1)} goes on`));
    Assert.areEqual(0, mask.headAtEnd(`x${secret.slice(0, 30)}`));
    Assert.areEqual(0, mask.tailAtStart(`${secret.slice(-31)}x`));
  }

  @TestMethod
  public refusesABlankSecret(): void {
    Assert.areEqual("value", Assert.throws(() => new SecretMask(" "), ArgumentException).parameterName);
  }
}
