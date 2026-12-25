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
    const json = { identity: "p1", folder: "Files not put back", path: "/work/Files not put back" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(NotPutBackDoneParams.fromJson(json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new NotPutBackDoneParams(" ", "a", "/a"), ArgumentException);
    Assert.throws(() => new NotPutBackDoneParams("p1", " ", "/a"), ArgumentException);
    Assert.throws(() => new NotPutBackDoneParams("p1", "a", " "), ArgumentException);
    Assert.areEqual("$.identity", Assert.throws(() => NotPutBackDoneParams.fromJson({ identity: " ", folder: "a", path: "/a" }), JsonException).path);
    Assert.areEqual("$.folder", Assert.throws(() => NotPutBackDoneParams.fromJson({ identity: "p1", folder: " ", path: "/a" }), JsonException).path);
    Assert.areEqual("$.path", Assert.throws(() => NotPutBackDoneParams.fromJson({ identity: "p1", folder: "a" }), JsonException).path);
  }
}
