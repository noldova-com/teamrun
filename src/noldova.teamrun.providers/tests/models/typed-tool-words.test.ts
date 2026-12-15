/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { TypedToolWords } from "@noldova/teamrun.providers";

@TestClass
export class TypedToolWordsTests {
  private static readonly words: TypedToolWords = new TypedToolWords("Typed.", "It may not have been typed.", "It wasn't typed: ", "the call was denied.",
    new Map([["the window is closed.", /^Error: closed\.$/u], ["the app is busy.", /^Error: busy\.$/u]]));

  @TestMethod
  @TestData("Error: closed.", false, "It wasn't typed: the window is closed.")
  @TestData("  Error: busy.\n", false, "It wasn't typed: the app is busy.")
  @TestData("Error: busy. hunter2", false, "It may not have been typed.")
  @TestData("hunter2", false, "It may not have been typed.")
  @TestData("hunter2", true, "It wasn't typed: the call was denied.")
  @TestData("Error: busy.", true, "It wasn't typed: the call was denied.")
  public saysInItsOwnWordsWhyACallFailed(text: string, isDenied: boolean, expected: string): void {
    Assert.areEqual(expected, TypedToolWordsTests.words.failureOf(text, isDenied));
  }
}
