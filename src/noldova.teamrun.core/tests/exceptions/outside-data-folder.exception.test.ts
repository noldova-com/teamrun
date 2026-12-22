/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CoreException, OutsideDataFolderException, Resources } from "@noldova/teamrun.core";

@TestClass
export class OutsideDataFolderExceptionTests {
  @TestMethod
  public saysThatThePlaceWasLeftAloneUnderItsOwnName(): void {
    const exception = new OutsideDataFolderException();

    Assert.isInstanceOf(exception, CoreException);
    Assert.areEqual(`OutsideDataFolderException|${Resources.outsideDataFolder}`, `${exception.name}|${exception.message}`);
  }
}
