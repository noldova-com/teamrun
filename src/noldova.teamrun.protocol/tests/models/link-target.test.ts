/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { LinkTarget, LinkTargetKind } from "@noldova/teamrun.protocol";

@TestClass
export class LinkTargetTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    for (const kind of Object.values(LinkTargetKind)) {
      const target = LinkTarget.fromJson(new LinkTarget("/work/map builds", kind).toJson());

      Assert.areEqual("/work/map builds", target.path);
      Assert.areEqual(kind, target.kind);
    }
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new LinkTarget(String.empty, LinkTargetKind.File), ArgumentException);
    Assert.areEqual("$.path", Assert.throws(() => LinkTarget.fromJson({ path: " ", kind: "File" }), JsonException).path);
    Assert.areEqual("$.kind", Assert.throws(() => LinkTarget.fromJson({ path: "/a", kind: "Pipe" }), JsonException).path);
  }
}
