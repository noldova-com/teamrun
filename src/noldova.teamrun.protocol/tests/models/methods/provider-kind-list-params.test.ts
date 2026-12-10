/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProviderKindListParams } from "@noldova/teamrun.protocol";

@TestClass
export class ProviderKindListParamsTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify([{ refresh: true }, { refresh: false }]),
      JSON.stringify([true, false].map(t => ProviderKindListParams.fromJson(new ProviderKindListParams(t).toJson()).toJson())));
  }

  @TestMethod
  public readsANullValueAMissingRefreshAndANullOneAsNoRefresh(): void {
    Assert.areEqual(JSON.stringify([false, false, false, false]),
      JSON.stringify([null, {}, { refresh: null }].map(t => ProviderKindListParams.fromJson(t).refresh).concat(new ProviderKindListParams().refresh)));
  }

  @TestMethod
  public rejectsARefreshThatIsNotABooleanAndAValueThatIsNotAnObject(): void {
    Assert.areEqual("$.refresh", Assert.throws(() => ProviderKindListParams.fromJson({ refresh: "yes" }), JsonException).path);
    Assert.throws(() => ProviderKindListParams.fromJson("refresh"), JsonException);
  }
}
