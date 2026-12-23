/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException, JsonReader, type JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, DetailKind, JsonDepth, MessageDetail, Resources } from "@noldova/teamrun.protocol";

@TestClass
export class JsonDepthTests {
  @TestMethod
  public keepsAValueWithinTheLevelsAndReplacesOnlyWhatNestsDeeper(): void {
    const kept = { a: { b: [1, { c: 2 }] }, d: [] };
    const note = "Nested more than 3 levels deep, so TeamRun left the rest out.";

    Assert.isTrue(kept === JsonDepth.limit(kept, 4));
    Assert.areEqual(JSON.stringify({ a: { b: [1, note] }, d: [] }), JSON.stringify(JsonDepth.limit(kept, 3)));
    Assert.areEqual(JSON.stringify({ a: { b: [1, { c: 2 }] }, d: [] }), JSON.stringify(kept));
    Assert.areEqual(JSON.stringify(["text", null, 1, true]), JSON.stringify(["text", null, 1, true].map(t => JsonDepth.limit(t, 0))));
    Assert.areEqual("{\"__proto__\":{\"x\":\"Nested more than 2 levels deep, so TeamRun left the rest out.\"}}",
      JSON.stringify(JsonDepth.limit(JSON.parse("{\"__proto__\":{\"x\":{}}}") as JsonValue, 2)));
  }

  @TestMethod
  @TestData(64)
  @TestData(65)
  @TestData(50_000)
  public readsAnyDepthWhileEveryOtherRefusalStays(levels: number): void {
    const text = JsonDepthTests.nested(levels);

    Assert.areEqual(Math.min(levels, 64), JsonDepthTests.levelsOf(JsonDepth.parse(text).toJson()));
    Assert.areEqual(Math.min(levels, 64), JsonDepthTests.levelsOf(JsonDepth.parseValue(text)));
    Assert.areEqual(levels > 64, levels > 64 && JSON.stringify(JsonDepth.read(JSON.parse(text))).includes(Resources.formatNestedTooDeep(64)));
    Assert.throws(() => JsonDepth.parse("{"), JsonException);
    Assert.throws(() => JsonDepth.parse("[]"), JsonException);
    Assert.throws(() => JsonDepth.parse("{\"a\":1e400}"), JsonException);
    Assert.throws(() => JsonDepth.read(undefined), JsonException);
  }

  @TestMethod
  public keepsAStepsAndAnApprovalsPayloadShallowEnoughForEveryMessageThatCarriesIt(): void {
    const payload = JSON.parse(JsonDepthTests.nested(200)) as JsonValue;
    const detail = new MessageDetail(0, DetailKind.Note, "deep", payload, "t");
    const approval = new Approval("a", "m", ApprovalKind.Tool, "tool", "Deep", payload, [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)],
      ApprovalStatus.Pending, null, "t", null);

    Assert.areEqual(48, JsonDepthTests.levelsOf(detail.payload));
    Assert.areEqual(48, JsonDepthTests.levelsOf(approval.payload));
    Assert.areEqual("deep", detail.text);
    Assert.areEqual("true,true,true,false,false", [detail.payload, approval.payload, JsonDepth.parse(JsonDepthTests.nested(65)).toJson(), { a: [1, "b"] }, null]
      .map(t => JsonDepth.isCut(t)).join());
    Assert.areEqual(JSON.stringify(detail.toJson()), JSON.stringify(MessageDetail.fromJson(detail.toJson()).toJson()));
    Assert.isNotNull(JsonReader.fromValue({ event: { result: { messages: [{ details: [detail.toJson()] }] } } }));
  }

  private static nested(levels: number): string {
    return "{\"a\":".repeat(levels - 1) + "{}" + "}".repeat(levels - 1);
  }

  private static levelsOf(value: JsonValue): number {
    return Object.isObject(value) ? 1 + Math.max(0, ...Object.values(value).map(t => JsonDepthTests.levelsOf(t as JsonValue))) : 0;
  }
}
