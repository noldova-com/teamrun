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
  private static readonly notice: object = { identity: "p1", rootPath: "/work/trail-site", path: "/work/trail-site/Files not put back",
    folder: "Files not put back", paths: ["menu.html"], version: "v1", mark: "7:9" };

  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { notices: [NotPutBackListTests.notice] };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(NotPutBackList.fromJson(json).toJson()));
  }

  @TestMethod
  public tellsTheRestoredFolderItselfFromOneMadeInIt(): void {
    Assert.areEqual("true,false", [".", "Files"].map(t => new NotPutBackNotice("p1", "/work", "/work", t, [], "v1", "").isInPlace).join());
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new NotPutBackNotice(" ", "/work", "/work/Files", "Files", [], "v1", ""), ArgumentException);
    Assert.throws(() => new NotPutBackNotice("p1", " ", "/work/Files", "Files", [], "v1", ""), ArgumentException);
    Assert.throws(() => new NotPutBackNotice("p1", "/work", " ", "Files", [], "v1", ""), ArgumentException);
    Assert.throws(() => new NotPutBackNotice("p1", "/work", "/work/Files", " ", [], "v1", ""), ArgumentException);
    Assert.throws(() => new NotPutBackNotice("p1", "/work", "/work/Files", "Files", [], " ", ""), ArgumentException);
    for (const [field, value] of Object.entries({ identity: " ", rootPath: " ", path: " ", folder: " ", paths: null, version: " ", mark: null }))
      Assert.areEqual(`$.notices.0.${field}`,
        Assert.throws(() => NotPutBackList.fromJson({ notices: [{ ...NotPutBackListTests.notice, [field]: value }] }), JsonException).path);
  }
}
