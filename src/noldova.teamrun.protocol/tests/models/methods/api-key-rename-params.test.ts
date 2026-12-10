/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApiKeyRenameParams } from "@noldova/teamrun.protocol";

@TestClass
export class ApiKeyRenameParamsTests {
  @TestMethod
  public carriesTheKeyAndItsNewNameAndRefusesEitherBlank(): void {
    const read = ApiKeyRenameParams.fromJson(new ApiKeyRenameParams("k1", "Home").toJson());
    Assert.areEqual(JSON.stringify({ apiKeyId: "k1", label: "Home" }), JSON.stringify(read.toJson()));
    Assert.areEqual("apiKeyId", Assert.throws(() => new ApiKeyRenameParams(" ", "Home"), ArgumentException).parameterName);
    Assert.areEqual("label", Assert.throws(() => new ApiKeyRenameParams("k1", ""), ArgumentException).parameterName);
  }
}
