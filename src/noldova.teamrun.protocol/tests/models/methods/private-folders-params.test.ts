/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PrivateFolder, PrivateFoldersParams } from "@noldova/teamrun.protocol";

@TestClass
export class PrivateFoldersParamsTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { folders: ["/work/shop"] };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(PrivateFoldersParams.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(new PrivateFoldersParams(["/work/shop"]).toJson()));
    Assert.throws(() => PrivateFoldersParams.fromJson({ folders: "/work/shop" }), JsonException);
  }

  @TestMethod
  public keepsTheEntriesAndTheirPlace(): void {
    Assert.areEqual("/link,/work/shop", PrivateFoldersParams.keeping(new PrivateFolder("/link", "/work/shop", ["/link"])).folders.join());
  }
}
