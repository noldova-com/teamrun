/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CreatedPullRequestUnreadException, RuntimeException } from "@noldova/teamrun.runtime";

@TestClass
export class CreatedPullRequestUnreadExceptionTests {
  @TestMethod
  public carriesItsNameAndSaysWhatOfTheAnswerCouldntBeRead(): void {
    const exception = new CreatedPullRequestUnreadException("The tool's answer has no text.");

    Assert.isInstanceOf(exception, RuntimeException);
    Assert.areEqual("CreatedPullRequestUnreadException", exception.name);
    Assert.areEqual("The tool's answer has no text.", exception.message);
  }
}
