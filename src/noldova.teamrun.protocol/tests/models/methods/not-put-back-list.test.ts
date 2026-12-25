/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { NotPutBackList, NotPutBackNotice } from "@noldova/teamrun.protocol";

@TestClass
export class NotPutBackListTests {
  private static readonly notice: object = { identity: "p1", path: "/work/trail-site/Files not put back", folder: "Files not put back", paths: ["menu.html"] };

  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { notices: [NotPutBackListTests.notice] };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(NotPutBackList.fromJson(json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new NotPutBackNotice(" ", "/work", "Files", []), ArgumentException);
    Assert.throws(() => new NotPutBackNotice("p1", " ", "Files", []), ArgumentException);
    Assert.throws(() => new NotPutBackNotice("p1", "/work", " ", []), ArgumentException);
    for (const [field, value] of Object.entries({ identity: " ", path: " ", folder: " ", paths: null }))
      Assert.areEqual(`$.notices.0.${field}`,
        Assert.throws(() => NotPutBackList.fromJson({ notices: [{ ...NotPutBackListTests.notice, [field]: value }] }), JsonException).path);
  }
}
