/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CoreException, WorkCheckException } from "@noldova/teamrun.core";

@TestClass
export class WorkCheckExceptionTests {
  @TestMethod
  public carriesItsNameAndWords(): void {
    const exception = new WorkCheckException("Ada can't answer now.");

    Assert.isInstanceOf(exception, CoreException);
    Assert.areEqual("WorkCheckException: Ada can't answer now.", `${exception.name}: ${exception.message}`);
  }
}
