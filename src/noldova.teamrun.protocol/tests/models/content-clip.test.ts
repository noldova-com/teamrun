/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ContentClip } from "@noldova/teamrun.protocol";

@TestClass
export class ContentClipTests {
  @TestMethod
  public writesAPathFromKeysAndIndexes(): void {
    Assert.areEqual("$.\"payload\".\"output\"[2].\"text\"", ContentClip.pathOf(["payload", "output", 2, "text"]));
    Assert.areEqual("$.\"text\"", ContentClip.pathOf(["text"]));
  }

  @TestMethod
  public escapesAQuoteOrABackslashInAKeyAndReadsItBack(): void {
    const path = ContentClip.pathOf(["payload", "a\"b\\c", 1]);
    const clip = new ContentClip(path, 300_000);
    const filled = clip.filled({ payload: { ["a\"b\\c"]: ["x", "preview"] } }, "full");

    Assert.areEqual("$.\"payload\".\"a\\\"b\\\\c\"[1]", path);
    Assert.areEqual(JSON.stringify(["payload", "a\"b\\c", 1]), JSON.stringify(clip.segments()));
    Assert.areEqual(JSON.stringify({ payload: { ["a\"b\\c"]: ["x", "full"] } }), JSON.stringify(filled));
    Assert.throws(() => new ContentClip("$.\"a\"b\"", 1), ArgumentException);
    Assert.throws(() => new ContentClip("$.\"a\\b\"", 1), ArgumentException);
  }

  @TestMethod
  public refusesAPathThatStopsWithinAKeyOrAnIndexOrHoldsAnythingElse(): void {
    const refused = ["", "$", "payload", "$payload", "$.payload", "$.\"a", "$.\"a\\", "$.\"a\\\"", "$[", "$[]", "$[1", "$[a]", "$[-1]", "$[1 ]", "$.\"a\"x", "$[1]x", " $[1]"];

    Assert.areEqual("[]", JSON.stringify(refused.filter(t => ContentClip.isPath(t))));
    Assert.isTrue(["$.\"\"", "$[0]", "$[1][2]", "$.\"a\\\"\"[10].\"]\""].every(t => ContentClip.isPath(t)));
  }

  @TestMethod
  public readsItsSegmentsBack(): void {
    const clip = new ContentClip("$.\"payload\".\"output\"[2].\"text\"", 300_000);

    Assert.areEqual(JSON.stringify(["payload", "output", 2, "text"]), JSON.stringify(clip.segments()));
    Assert.areEqual(300_000, clip.length);
  }

  @TestMethod
  public fillsTheValueAtItsPathAndLeavesTheRest(): void {
    const clip = new ContentClip("$.\"payload\".\"output\"[1]", 9);
    const item = { text: "kept", payload: { output: ["a", "preview", "c"], other: 1 } };

    const filled = clip.filled(item, "full text");

    Assert.areEqual(JSON.stringify({ text: "kept", payload: { output: ["a", "full text", "c"], other: 1 } }), JSON.stringify(filled));
    Assert.areEqual(JSON.stringify(["a", "preview", "c"]), JSON.stringify(item.payload.output));
  }

  @TestMethod
  public fillsAnObjectKeepingItsTypeAndLeavesOneWithoutThePathOrWithAnIndexFirstAsItIs(): void {
    const item = { text: "kept", payload: { lines: ["a", "b", "c"] } };

    const filled = new ContentClip("$.\"payload\".\"lines\"", 3).filledIn(item, ["a"]);

    Assert.areEqual(JSON.stringify({ text: "kept", payload: { lines: ["a"] } }), JSON.stringify(filled));
    Assert.areEqual(item, new ContentClip("$.\"missing\"", 3).filledIn(item, "x"));
    Assert.areEqual(item, new ContentClip("$[0]", 3).filledIn(item, "x"));
  }

  @TestMethod
  public leavesAnItemWithoutThePathUnchanged(): void {
    const clip = new ContentClip("$.\"payload\".\"missing\"", 9);
    const item = { payload: { output: "x" } };

    Assert.areEqual(JSON.stringify(item), JSON.stringify(clip.filled(item, "full")));
    Assert.areEqual("\"plain\"", JSON.stringify(clip.filled("plain", "full")));
  }

  @TestMethod
  public findsTheValueAtItsPathAndNothingForAPathThatIsNotThere(): void {
    const item = { payload: { rows: [{ text: "b" }] } };
    const valueAt = (...segments: readonly (string | number)[]): string =>
      JSON.stringify(new ContentClip(ContentClip.pathOf(segments), 0).valueIn(item) ?? null);

    Assert.areEqual("\"b\"", valueAt("payload", "rows", 0, "text"));
    Assert.areEqual("null,null,null,null,null", [valueAt("other"), valueAt("payload", 0), valueAt("payload", "rows", "length"),
      valueAt("payload", "rows", 0, "text", "length"), valueAt("toString")].join(","));
  }

  @TestMethod
  public rejectsAnInvalidPathOrLength(): void {
    Assert.throws(() => new ContentClip("payload.output", 1), ArgumentException);
    Assert.throws(() => new ContentClip("$", 1), ArgumentException);
    Assert.throws(() => new ContentClip("$.\"a\"", -1), ArgumentOutOfRangeException);
    Assert.throws(() => new ContentClip("$.\"a\"", 0.5), ArgumentOutOfRangeException);
  }

  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { path: "$.\"payload\".\"output\"", length: 300_000 };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(ContentClip.fromJson(json).toJson()));
    Assert.throws(() => ContentClip.fromJson({ path: "$.\"a\"" }), JsonException);
  }
}
