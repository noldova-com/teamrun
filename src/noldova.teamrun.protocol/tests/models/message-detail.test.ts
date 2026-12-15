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
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ContentClip, DetailKind, MessageDetail, Resources } from "@noldova/teamrun.protocol";

@TestClass
export class MessageDetailTests {
  @TestMethod
  @TestData(" npm test ", "npm test", true)
  @TestData("Execute `npm test`", "npm test", true)
  @TestData("Run 'npm test'", "npm test", true)
  @TestData("Bash: npm test", "npm test", true)
  @TestData("$ npm test", "npm test", true)
  @TestData("Check the tools folder", "ls", false)
  @TestData("Run the test suite", "test", false)
  public recognizesOnlyAWholeCommandInTheTitle(title: string, command: string, expected: boolean): void {
    Assert.areEqual(expected, MessageDetail.repeatsCommand(title, command));
  }

  @TestMethod
  public holdsOnePieceOfAMessage(): void {
    const detail = new MessageDetail(2, DetailKind.Command, "npm test", { exitCode: 0 }, "t");

    Assert.areEqual(2, detail.sequence);
    Assert.areEqual(DetailKind.Command, detail.kind);
    Assert.areEqual("npm test", detail.text);
    Assert.areEqual("{\"exitCode\":0}", JSON.stringify(detail.payload));
  }

  @TestMethod
  public keepsWhenItsCommandEndedOnlyWhenThatIsKnown(): void {
    const ended = new MessageDetail(0, DetailKind.Command, "npm test", null, "t", null, [], [], "u");
    const open = new MessageDetail(0, DetailKind.Command, "npm test", null, "t");

    Assert.areEqual("u", MessageDetail.fromJson(ended.toJson()).endedAt);
    Assert.isNull(MessageDetail.fromJson(open.toJson()).endedAt);
    Assert.isFalse("endedAt" in open.toJson());
    Assert.throws(() => new MessageDetail(0, DetailKind.Command, "npm test", null, "t", null, [], [], " "), ArgumentException);
  }

  @TestMethod
  public allowsEmptyTextWhenTheContentIsInThePayload(): void {
    const detail = new MessageDetail(0, DetailKind.FileChange, String.empty, { paths: ["src/app.ts"] }, "t");

    Assert.areEqual(String.empty, detail.text);
  }

  @TestMethod
  public rejectsInvalidSequencesAndBlankTimestamps(): void {
    Assert.throws(() => new MessageDetail(-1, DetailKind.Text, "x", null, "t"), ArgumentOutOfRangeException);
    Assert.throws(() => new MessageDetail(0.5, DetailKind.Text, "x", null, "t"), ArgumentOutOfRangeException);
    Assert.throws(() => new MessageDetail(0, DetailKind.Text, "x", null, String.empty), ArgumentException);
  }

  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { sequence: 1, kind: "Error", text: "Provider disconnected.", payload: null, createdAt: "2026-09-08T09:00:09Z" };
    const detail = MessageDetail.fromJson(json);

    Assert.areEqual(DetailKind.Error, detail.kind);
    Assert.isNull(detail.payload);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(detail.toJson()));
  }

  @TestMethod
  @TestData(256, "$ npm test\n{0}", false)
  @TestData(256, "$ npm test\n{0}\n(exit 0)", false)
  @TestData(4000, "{0}", false)
  @TestData(255, "$ npm test\n{0}", true)
  @TestData(0, "$ npm test\n{0}", true)
  @TestData(256, "npm test", true)
  public holdsALongCommandOutputOnceWhenItsTextContainsIt(length: number, textFormat: string, hasOwnCopy: boolean): void {
    const output = "ok 1 ✓\n".repeat(length).slice(0, length);
    const json = {
      sequence: 1, kind: "Command", text: textFormat.replace("{0}", output), payload: { shellCommand: "npm test", shellOutput: output, exitCode: 0 },
      createdAt: "t"
    };
    const detail = MessageDetail.fromJson(json);
    const held = Object.getOwnPropertyDescriptor(detail.payload, Resources.shellOutputField);

    Assert.areEqual(hasOwnCopy, Object.isString(held?.value));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(detail.toJson()));
    Assert.areEqual(JSON.stringify(json.payload), JSON.stringify(structuredClone(detail.payload)));
  }

  @TestMethod
  public leavesAPayloadWithoutItsOwnOutputAsItIs(): void {
    for (const payload of [null, ["ok 1"], { output: "ok 1" }, { shellOutput: 1 }])
      Assert.areEqual(JSON.stringify(payload), JSON.stringify(MessageDetail.fromJson({ sequence: 1, kind: "Command", text: "ok 1", payload, createdAt: "t" }).payload));
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const image = { sequence: 0, kind: "image", text: String.empty, payload: null, createdAt: "t" };
    const badKind = Assert.throws(() => MessageDetail.fromJson(image, "$.details.0"), JsonException);
    const missingPayload = Assert.throws(() => MessageDetail.fromJson({ sequence: 0, kind: "Text", text: String.empty, createdAt: "t" }), JsonException);

    Assert.areEqual("$.details.0.kind", badKind.path);
    Assert.areEqual("$.payload", missingPayload.path);
  }

  @TestMethod
  public namesTheSubAgentItBelongsToAndKeepsTheFieldOutForTheReplysOwn(): void {
    const json = { sequence: 4, kind: "Command", text: "ls", payload: null, createdAt: "t", parentSequence: 2 };
    const nested = MessageDetail.fromJson(json);
    const own = MessageDetail.fromJson({ sequence: 1, kind: "Text", text: "Hi", payload: null, createdAt: "t", parentSequence: null });

    Assert.areEqual(2, nested.parentSequence);
    Assert.isTrue(nested.isNested);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(nested.toJson()));
    Assert.isNull(own.parentSequence);
    Assert.isFalse(own.isNested);
    Assert.isFalse(Object.hasOwn(own.toJson(), "parentSequence"));
  }

  @TestMethod
  public rejectsAParentThatIsntAnEarlierDetail(): void {
    for (const parent of [-1, 1.5, 3, 4])
      Assert.throws(() => new MessageDetail(3, DetailKind.Note, "x", null, "t", parent), ArgumentOutOfRangeException);
    Assert.throws(() => MessageDetail.fromJson({ sequence: 3, kind: "Note", text: "x", payload: null, createdAt: "t", parentSequence: "2" }), JsonException);
  }

  @TestMethod
  public keepsTheReplysTextItsOwn(): void {
    const error = Assert.throws(() => new MessageDetail(3, DetailKind.Text, "x", null, "t", 2), ArgumentException);

    Assert.areEqual(Resources.parentSequenceField, error.parameterName);
    Assert.areEqual(JSON.stringify([null, 2]), JSON.stringify([new MessageDetail(3, DetailKind.Text, "x", null, "t").parentSequence,
      new MessageDetail(3, DetailKind.Reasoning, "x", null, "t", 2).parentSequence]));
  }

  @TestMethod
  public carriesItsClipsThroughJsonOnlyWhenItHasAny(): void {
    const json = { sequence: 1, kind: "Command", text: "x", payload: { output: "preview" }, createdAt: "t", clips: [{ path: "$.\"payload\".\"output\"", length: 300_000 }] };
    const clipped = MessageDetail.fromJson(json);
    const whole = new MessageDetail(1, DetailKind.Command, "x", { output: "full" }, "t");

    Assert.areEqual(1, clipped.clips.length);
    Assert.areEqual(300_000, clipped.clips[0]?.length);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(clipped.toJson()));
    Assert.isFalse(Object.hasOwn(whole.toJson(), Resources.clipsField));
    Assert.areEqual(0, whole.clips.length);
    Assert.areEqual(JSON.stringify(new ContentClip("$.\"text\"", 2).toJson()),
      JSON.stringify(new MessageDetail(0, DetailKind.Text, "ab", null, "t", null, [new ContentClip("$.\"text\"", 2)]).clips[0]?.toJson()));
  }

  @TestMethod
  public carriesItsCutsThroughJsonOnlyWhenItHasAny(): void {
    const json = { sequence: 1, kind: "Command", text: "x", payload: { cells: [0] }, createdAt: "t", cuts: [{ path: "$.\"payload\".\"cells\"", length: 200_000 }] };
    const cut = MessageDetail.fromJson(json);
    const whole = new MessageDetail(1, DetailKind.Command, "x", { cells: [0, 1] }, "t");

    Assert.areEqual("$.\"payload\".\"cells\" 200000", `${String(cut.cuts[0]?.path)} ${String(cut.cuts[0]?.length)}`);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(cut.toJson()));
    Assert.isFalse(Object.hasOwn(whole.toJson(), Resources.cutsField));
    Assert.areEqual(0, whole.cuts.length);
  }

  @TestMethod
  public isPartialWhenItHasAClipOrACut(): void {
    const clip = new ContentClip("$.\"payload\".\"cells\"", 2);

    Assert.areEqual(JSON.stringify([false, true, true]), JSON.stringify([new MessageDetail(0, DetailKind.Text, "x", null, "t"),
      new MessageDetail(0, DetailKind.Text, "x", null, "t", null, [clip]), new MessageDetail(0, DetailKind.Text, "x", null, "t", null, [], [clip])].map(t => t.isPartial)));
  }
}
