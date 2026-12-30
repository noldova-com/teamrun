/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PrivateFolder, PrivateFoldersPayload } from "@noldova/teamrun.protocol";

@TestClass
export class PrivateFoldersPayloadTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const [shop, garden] = [new PrivateFolder("/work/shop", "/work/shop", ["/work/shop"]), new PrivateFolder("/work/garden", "/work/garden", ["/work/garden"])];
    const json = { isReadable: true, folders: [shop.toJson()], goneFolders: [garden.toJson()] };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(PrivateFoldersPayload.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(new PrivateFoldersPayload(true, [shop], [garden]).toJson()));
    Assert.areEqual(JSON.stringify({ isReadable: false, folders: [], goneFolders: [] }), JSON.stringify(new PrivateFoldersPayload(false).toJson()));
    Assert.throws(() => PrivateFoldersPayload.fromJson({ ...json, isReadable: "yes" }), JsonException);
  }
}
