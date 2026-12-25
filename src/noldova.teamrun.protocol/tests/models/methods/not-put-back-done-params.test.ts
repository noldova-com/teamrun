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
import { NotPutBackDoneParams } from "@noldova/teamrun.protocol";

@TestClass
export class NotPutBackDoneParamsTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { identity: "p1", folder: "Files not put back", path: "/work/Files not put back", version: "v1", mark: "" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(NotPutBackDoneParams.fromJson(json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new NotPutBackDoneParams(" ", "a", "/a", "v1", "7:9"), ArgumentException);
    Assert.throws(() => new NotPutBackDoneParams("p1", " ", "/a", "v1", "7:9"), ArgumentException);
    Assert.throws(() => new NotPutBackDoneParams("p1", "a", " ", "v1", "7:9"), ArgumentException);
    Assert.throws(() => new NotPutBackDoneParams("p1", "a", "/a", " ", "7:9"), ArgumentException);
    const json = { identity: "p1", folder: "a", path: "/a", version: "v1", mark: "7:9" };
    for (const [field, value] of Object.entries({ identity: " ", folder: " ", path: " ", version: " ", mark: null }))
      Assert.areEqual(`$.${field}`, Assert.throws(() => NotPutBackDoneParams.fromJson({ ...json, [field]: value }), JsonException).path);
  }
}
