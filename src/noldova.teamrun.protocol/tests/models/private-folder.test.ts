/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PrivateFolder } from "@noldova/teamrun.protocol";

@TestClass
export class PrivateFolderTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { folder: "/link", place: "/work/shop", entries: ["/link", "/work/shop"] };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(PrivateFolder.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(new PrivateFolder("/link", "/work/shop", ["/link", "/work/shop"]).toJson()));
    Assert.throws(() => PrivateFolder.fromJson({ ...json, entries: "/link" }), JsonException);
  }
}
