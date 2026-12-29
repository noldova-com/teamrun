/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PrivateFoldersPayload } from "@noldova/teamrun.protocol";

@TestClass
export class PrivateFoldersPayloadTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { isReadable: true, folders: ["/work/shop"], goneFolders: ["/work/garden"] };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(PrivateFoldersPayload.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(new PrivateFoldersPayload(true, ["/work/shop"], ["/work/garden"]).toJson()));
    Assert.areEqual(JSON.stringify({ isReadable: false, folders: [], goneFolders: [] }), JSON.stringify(new PrivateFoldersPayload(false).toJson()));
    Assert.throws(() => PrivateFoldersPayload.fromJson({ ...json, isReadable: "yes" }), JsonException);
  }
}
