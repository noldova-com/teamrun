/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DetailKind, FileBirth, FileChangeSummary, FilePast, Message, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, Provenance,
  ReplyPage, ReplyPanel, ReplyPlan, ReplySummary, RequestedSettings, SubAgent, SubAgentStatus } from "@noldova/teamrun.protocol";

@TestClass
export class ReplySummaryTests {
  @TestMethod
  public omitsBodiesAndImageDataButKeepsTitlesToolIdentityAndFileCounts(): void {
    const large = "body-content".repeat(10000);
    const message = ReplySummaryTests.message([
      new MessageDetail(0, DetailKind.Text, large, null, "t"),
      new MessageDetail(1, DetailKind.Command, `$ run\n${large}`, { tool: "Bash", toolUseId: "t1", isError: false, output: large, status: "declined", denied: true }, "t"),
      new MessageDetail(2, DetailKind.Note, "Image", { itemType: "imageGeneration", imageData: large }, "t"),
      new MessageDetail(3, DetailKind.FileChange, "Edited a.ts", { changes: [{ path: "a.ts", kind: "update", diff: "@@ h\n-old\n+new\n+again" }] }, "t"),
      new MessageDetail(4, DetailKind.Reasoning, "x".repeat(1000), [1, 2], "t"),
      new MessageDetail(5, DetailKind.Note, "Note", { tool: 3, source: "s".repeat(700) }, "t"),
      new MessageDetail(6, DetailKind.Note, "Plain", null, "t")
    ]);
    const summary = ReplySummary.fromMessage(message);
    const page = new ReplyPage([summary], true, false);
    const restored = ReplyPage.fromJson(page.toJson());
    const json = JSON.stringify(page.toJson());
    Assert.isFalse(json.includes(large));
    Assert.isFalse(json.includes("imageData"));
    Assert.isFalse(json.includes("@@ h"));
    Assert.areEqual(6, summary.preview.details.length);
    Assert.areEqual("$ run", summary.preview.details[0]?.text);
    Assert.areEqual("{\"tool\":\"Bash\",\"toolUseId\":\"t1\",\"isError\":false,\"status\":\"declined\",\"denied\":true}",
      JSON.stringify(summary.preview.details[0]?.payload));
    Assert.areEqual(512, summary.preview.details[3]?.text.length);
    const file = summary.files[0];
    Assert.isDefined(file);
    Assert.areEqual(2, file.additions);
    Assert.areEqual(1, file.deletions);
    Assert.isTrue(file.hasDiff);
    Assert.areEqual(json, JSON.stringify(restored.toJson()));
    Assert.isTrue(restored.hasEarlier);
    Assert.isFalse(restored.hasLater);
    Assert.isTrue(summary.matches(ReplyPanel.Activity));
    Assert.isTrue(summary.matches(ReplyPanel.Changes));
    Assert.areEqual(large, message.details[0]?.text);
  }

  @TestMethod
  @TestData("\u{1F600}")
  @TestData("\u{1F469}\u200D\u{1F4BB}")
  @TestData("\u{1F1EB}\u{1F1F7}")
  @TestData("1\uFE0F\u20E3")
  public endsAPreviewTitleAndPayloadTextBeforeACharacterTheCutWouldSplit(character: string): void {
    const kept = "x".repeat(511);
    const message = ReplySummaryTests.message([new MessageDetail(0, DetailKind.Command, `${kept}${character}`, { source: `${kept}${character}` }, "t")]);

    const detail = ReplySummary.fromMessage(message).preview.details[0];

    Assert.areEqual(kept, detail?.text);
    Assert.areEqual(JSON.stringify({ source: kept }), JSON.stringify(detail?.payload));
  }

  @TestMethod
  public distinguishesActivityFromAnswersImagesWorkingTreeEvidenceAndHandOffNotesAndLines(): void {
    const details = [new MessageDetail(0, DetailKind.Text, "answer", null, "t"), new MessageDetail(1, DetailKind.Error, "error", null, "t"),
      new MessageDetail(2, DetailKind.Note, "image", { itemType: "imageGeneration" }, "t"),
      new MessageDetail(3, DetailKind.FileChange, "report", { source: "workingTree", changes: [{ path: "x", diff: "+a" }] }, "t"),
      new MessageDetail(4, DetailKind.Note, "incomplete", { source: "workingTree" }, "t"),
      new MessageDetail(5, DetailKind.Note, "The chain stopped", { source: "handOff" }, "t"),
      new MessageDetail(6, DetailKind.Note, "Bob handed off to Rita: out of usage", { source: "usageHandOff", handedOff: true }, "t")];
    const summary = ReplySummary.fromMessage(ReplySummaryTests.message(details));
    Assert.isFalse(summary.matches(ReplyPanel.Activity));
    Assert.isTrue(summary.matches(ReplyPanel.Changes));
    Assert.isFalse(ReplySummary.fromMessage(ReplySummaryTests.message([])).matches(ReplyPanel.Changes));
    const unprojected = new ReplySummary(ReplySummaryTests.message([...details.slice(0, 1), new MessageDetail(4, DetailKind.Note, "plain", null, "t")]), []);
    Assert.isTrue(unprojected.matches(ReplyPanel.Activity));
    const note = new ReplySummary(ReplySummaryTests.message([new MessageDetail(5, DetailKind.Note, "array", [], "t")]), []);
    Assert.isTrue(note.matches(ReplyPanel.Activity));
  }

  @TestMethod
  public leavesAReplyWhoseOnlyActivityIsItsPlanOutOfTheActivity(): void {
    const plan = new MessageDetail(1, DetailKind.Plan, "plan", { steps: [{ text: "Read", status: "pending" }] }, "t");

    Assert.isFalse(ReplySummaryTests.isListed(MessageStatus.Completed, [new MessageDetail(0, DetailKind.Text, "answer", null, "t"), plan]));
    Assert.isTrue(ReplySummaryTests.isListed(MessageStatus.Completed, [plan, new MessageDetail(2, DetailKind.Command, "> ls", null, "t")]));
  }

  @TestMethod
  public keepsASubAgentsOwnStepsOutOfThePreviewButCountsItsFileChanges(): void {
    const agent = new MessageDetail(1, DetailKind.SubAgent, "Find the parser", { toolUseId: "t1", status: "Running", isBackground: true, description: "Find the parser" }, "t");
    const summary = ReplySummary.fromMessage(ReplySummaryTests.message([
      new MessageDetail(0, DetailKind.Text, "answer", null, "t"), agent,
      new MessageDetail(2, DetailKind.Command, "> ls", null, "t", 1),
      new MessageDetail(3, DetailKind.Plan, "plan", { steps: [], explanation: null, text: "# Its own plan" }, "t", 1),
      new MessageDetail(4, DetailKind.FileChange, "Edited a.ts", { changes: [{ path: "a.ts", kind: "update", diff: "+a" }] }, "t", 1)]));

    Assert.areEqual(`1|null|${JSON.stringify(agent.payload)}`,
      `${summary.preview.details.map(t => t.sequence).join()}|${summary.preview.details[0]?.parentSequence}|${JSON.stringify(summary.preview.details[0]?.payload)}`);
    Assert.isTrue(summary.matches(ReplyPanel.Activity));
    Assert.isFalse(summary.matches(ReplyPanel.Plan));
    Assert.isTrue(summary.matches(ReplyPanel.SubAgents));
    Assert.areEqual(1, summary.files.length);
  }

  @TestMethod
  public listsAReplyInThePlanPanelOnlyWhenItHasAPlanAndKeepsThePlanWhole(): void {
    const text = `# Move the cache\n${"Step. ".repeat(200)}`;
    const plan = new MessageDetail(1, DetailKind.Plan, "Move the cache", { steps: [], explanation: null, text }, "t");

    Assert.isTrue(ReplySummaryTests.summaryOf([new MessageDetail(0, DetailKind.Text, "answer", null, "t"), plan]).matches(ReplyPanel.Plan));
    Assert.areEqual(text.trim(), ReplyPlan.ofDetails(ReplySummaryTests.summaryOf([plan]).preview.details)?.text);
    Assert.isFalse(ReplySummaryTests.summaryOf([new MessageDetail(0, DetailKind.Command, "> ls", null, "t")]).matches(ReplyPanel.Plan));
    Assert.isFalse(ReplySummaryTests.summaryOf([new MessageDetail(1, DetailKind.Plan, "plan", { steps: [], explanation: null }, "t")]).matches(ReplyPanel.Plan));
  }

  @TestMethod
  public leavesAReplyWhosePlanWasClearedOutOfThePlanPanelOnlyAndCarriesTheMarkThroughJson(): void {
    const plan = new MessageDetail(1, DetailKind.Plan, "Move the cache", { steps: [], explanation: null, text: "# Move the cache" }, "t");
    const agent = new MessageDetail(2, DetailKind.SubAgent, "Find the parser", { toolUseId: "t1", status: "Running", isBackground: true, description: "Find the parser" }, "t");
    const cleared = ReplySummary.fromMessage(ReplySummaryTests.message([plan, agent]), true);
    const kept = ReplySummary.fromMessage(ReplySummaryTests.message([plan, agent]));

    Assert.isFalse(cleared.matches(ReplyPanel.Plan));
    Assert.isTrue(cleared.matches(ReplyPanel.SubAgents));
    Assert.isTrue(kept.matches(ReplyPanel.Plan));
    Assert.isTrue(ReplySummary.fromJson(cleared.toJson()).planCleared);
    Assert.isTrue(new ReplySummary(cleared.preview, [], true).planCleared);
    Assert.isFalse(ReplySummary.fromJson(kept.toJson()).planCleared);
    Assert.isFalse("planCleared" in kept.toJson());
  }

  @TestMethod
  public leavesAReplyWhosePlanWasSupersededOutOfThePlanPanelOnlyAndCarriesTheMarkThroughJson(): void {
    const plan = new MessageDetail(1, DetailKind.Plan, "Move the cache", { steps: [], explanation: null, text: "# Move the cache" }, "t");
    const agent = new MessageDetail(2, DetailKind.SubAgent, "Find the parser", { toolUseId: "t1", status: "Running", isBackground: true, description: "Find the parser" }, "t");
    const superseded = ReplySummary.fromMessage(ReplySummaryTests.message([plan, agent]), false, true);
    const both = ReplySummary.fromJson(ReplySummary.fromMessage(ReplySummaryTests.message([plan]), true, true).toJson());

    Assert.isFalse(superseded.matches(ReplyPanel.Plan));
    Assert.isTrue(superseded.matches(ReplyPanel.SubAgents));
    Assert.areEqual("false,true", [ReplySummary.fromJson(superseded.toJson())].map(t => `${t.planCleared},${t.planSuperseded}`).join());
    Assert.areEqual("true,true", `${both.planCleared},${both.planSuperseded}`);
    Assert.isTrue(new ReplySummary(superseded.preview, [], false, true).planSuperseded);
    Assert.isFalse(new ReplySummary(superseded.preview, []).planSuperseded);
    Assert.isTrue(superseded.toJson()["planSuperseded"] === true);
    Assert.isFalse("planCleared" in superseded.toJson());
  }

  @TestMethod
  public listsAReplyInTheSubAgentsPanelOnlyWhenItStartedASubAgentItselfAndKeepsTheSubAgentWhole(): void {
    const payload = new SubAgent("t1", "Explore", "Find the parser", "haiku", SubAgentStatus.Completed, false, 14, 38200, 72000, `${"Found it. ".repeat(200)}`).toJson();
    const agent = new MessageDetail(1, DetailKind.SubAgent, "Find the parser", payload, "t");

    Assert.isTrue(ReplySummaryTests.summaryOf([new MessageDetail(0, DetailKind.Text, "answer", null, "t"), agent]).matches(ReplyPanel.SubAgents));
    Assert.areEqual(JSON.stringify(payload), JSON.stringify(ReplySummaryTests.summaryOf([agent]).preview.details[0]?.payload));
    Assert.isFalse(ReplySummaryTests.summaryOf([new MessageDetail(0, DetailKind.Command, "> ls", null, "t")]).matches(ReplyPanel.SubAgents));
    Assert.isFalse(ReplySummaryTests.summaryOf([new MessageDetail(0, DetailKind.Command, "> ls", null, "t"),
      new MessageDetail(1, DetailKind.Command, "> ls", null, "t"), new MessageDetail(2, DetailKind.SubAgent, "Nested", payload, "t", 1)]).matches(ReplyPanel.SubAgents));
  }

  @TestMethod
  public leavesACancelledReplysStoredCancelNoteOutOfTheActivity(): void {

    Assert.isFalse(ReplySummaryTests.isListed(MessageStatus.Cancelled, [ReplySummaryTests.cancelNote("The reply was cancelled.")]));
    Assert.isFalse(ReplySummaryTests.isListed(MessageStatus.Cancelled, [new MessageDetail(0, DetailKind.Text, "partial", null, "t"), ReplySummaryTests.cancelNote("Cancelled before this participant started.")]));
    Assert.isTrue(ReplySummaryTests.isListed(MessageStatus.Cancelled, [new MessageDetail(0, DetailKind.Command, "> ls", null, "t"), ReplySummaryTests.cancelNote("The reply was cancelled.")]));
    Assert.isTrue(ReplySummaryTests.isListed(MessageStatus.Completed, [ReplySummaryTests.cancelNote("The reply was cancelled.")]));
  }

  @TestMethod
  public keepsWhyNoCheckpointWasTakenAndLeavesOutOfTheChangesAReplyWhoseOnlyNoteRepeatsAnEarlierOne(): void {
    const note = new MessageDetail(0, DetailKind.Note, "This folder is too large to checkpoint.",
      { source: "workingTree", changesNote: true, partialEvidence: true, checkpointReason: "TooLarge", repeated: true }, "t");
    const summary = ReplySummary.fromMessage(ReplySummaryTests.message([note]));

    Assert.areEqual("{\"source\":\"workingTree\",\"changesNote\":true,\"checkpointReason\":\"TooLarge\",\"repeated\":true}", JSON.stringify(summary.preview.details[0]?.payload));
    Assert.isFalse(summary.matches(ReplyPanel.Changes));
    Assert.isTrue(ReplySummary.fromMessage(ReplySummaryTests.message([new MessageDetail(0, DetailKind.Note, "This folder is too large to checkpoint.",
      { source: "workingTree", changesNote: true, checkpointReason: "TooLarge" }, "t")])).matches(ReplyPanel.Changes));
  }

  @TestMethod
  public listsAReplyWhoseCommandsRanOutsideTheChatsFolderInTheChangesAndCarriesWhetherTheChatRanACommand(): void {
    const outside = new MessageDetail(1, DetailKind.Note, "Commands ran in /tmp", { source: "workingTree", changesNote: true, folders: ["/tmp"] }, "t");
    const summary = ReplySummary.fromMessage(ReplySummaryTests.message([new MessageDetail(0, DetailKind.Command, "ls", { cwd: "/tmp" }, "t"), outside]));
    const other = ReplySummary.fromMessage(ReplySummaryTests.message([new MessageDetail(1, DetailKind.Note, "Commands ran", { changesNote: "yes" }, "t"),
      new MessageDetail(2, DetailKind.Note, "plain", null, "t")]));

    Assert.areEqual("{\"source\":\"workingTree\",\"changesNote\":true}", JSON.stringify(summary.preview.details[1]?.payload));
    Assert.isTrue(summary.matches(ReplyPanel.Changes));
    Assert.isFalse(ReplySummary.fromMessage(ReplySummaryTests.message([outside])).matches(ReplyPanel.Activity));
    Assert.isFalse(other.matches(ReplyPanel.Changes));
    Assert.areEqual("true,false", [new ReplyPage([summary], false, false, true), new ReplyPage([], false, false)]
      .map(t => ReplyPage.fromJson(t.toJson()).ranCommands).join(","));
    Assert.isFalse(ReplyPage.fromJson({ replies: [], hasEarlier: false, hasLater: false }).ranCommands);
    Assert.throws(() => ReplyPage.fromJson({ replies: [], hasEarlier: false, hasLater: false, ranCommands: "yes" }), JsonException);
  }

  @TestMethod
  public carriesWhetherAPageMissesMessagesThatCouldNotBeRead(): void {
    Assert.areEqual("true,false", [new ReplyPage([], false, false, false, true), new ReplyPage([], false, false)]
      .map(t => ReplyPage.fromJson(t.toJson()).hasUnreadable).join(","));
    Assert.isFalse(ReplyPage.fromJson({ replies: [], hasEarlier: false, hasLater: false }).hasUnreadable);
    Assert.throws(() => ReplyPage.fromJson({ replies: [], hasEarlier: false, hasLater: false, hasUnreadable: "yes" }), JsonException);
  }

  @TestMethod
  public carriesTheEarlierPathsOfAMovedFileAndReadsAValueWithoutThemAsNeverMoved(): void {
    const moved = new FileChangeSummary("c", "move", 1, 0, true, false, ["a", "b"]);
    const still = new FileChangeSummary("c", "update", 1, 0, true);

    Assert.areEqual("a,b", FileChangeSummary.fromJson(moved.toJson()).earlierPaths.join(","));
    Assert.areEqual("a", moved.startPath);
    Assert.isFalse("earlierPaths" in still.toJson());
    Assert.areEqual(0, FileChangeSummary.fromJson(still.toJson()).earlierPaths.length);
    Assert.areEqual("c", still.startPath);
    Assert.throws(() => FileChangeSummary.fromJson({ ...moved.toJson(), earlierPaths: "a" }), JsonException);
  }

  @TestMethod
  public carriesWhatARowMustRememberOnlyWhereItsPathAndKindDontTellIt(): void {
    const past = new FilePast(FileBirth.Recreated, ["b"], ["c"], "\u0000a\u00002", true);
    const told = new FileChangeSummary("c", "move", 0, 0, false, false, ["a"], past);
    const plain = new FileChangeSummary("C:\\R\\b", "add", 1, 0, true, false, ["C:\\R\\a"]);
    const read = FileChangeSummary.fromJson(told.toJson()).past;

    Assert.areEqual(JSON.stringify(past), JSON.stringify(read));
    Assert.isFalse("past" in plain.toJson());
    Assert.areEqual("Written|c:/r/a,c:/r/b||\u0000c:/r/a|false",
      [plain.past.birth, plain.past.origins, plain.past.replaced, plain.past.identity, plain.past.isTouched].join("|"));
    Assert.areEqual("r1\u0000c:/r/a|a", [plain.past.identityIn("r1"), FilePast.plainOf("a", "delete", []).identityIn("r1")].join("|"));
    Assert.areEqual(JSON.stringify(plain.past), JSON.stringify(FileChangeSummary.fromJson({ ...plain.toJson(), past: {} }).past));
    Assert.throws(() => FileChangeSummary.fromJson({ ...plain.toJson(), past: { birth: "found" } }), JsonException);
  }

  @TestMethod
  public rejectsInvalidWireFieldsAndCounts(): void {
    Assert.throws(() => new FileChangeSummary(" ", "update", 0, 0, false), ArgumentException);
    Assert.throws(() => new FileChangeSummary("a", "update", -1, 0, true), ArgumentOutOfRangeException);
    Assert.throws(() => new FileChangeSummary("a", "update", 0, 1.5, true), ArgumentOutOfRangeException);
    const value = new FileChangeSummary("a", "add", 1, 0, true).toJson();
    Assert.throws(() => FileChangeSummary.fromJson({ ...value, hasDiff: "yes" }), JsonException);
    Assert.throws(() => ReplySummary.fromJson({ preview: {}, files: [] }), JsonException);
    Assert.throws(() => ReplyPage.fromJson({ replies: [], hasEarlier: false }), JsonException);
  }

  private static summaryOf(details: readonly MessageDetail[]): ReplySummary {
    return ReplySummary.fromMessage(ReplySummaryTests.message(details));
  }

  private static isListed(status: MessageStatus, details: readonly MessageDetail[]): boolean {
    return ReplySummary.fromMessage(ReplySummaryTests.message(details).withStatus(status, "t2")).matches(ReplyPanel.Activity);
  }

  private static cancelNote(text: string): MessageDetail {
    return new MessageDetail(1, DetailKind.Note, text, null, "t");
  }

  @TestMethod
  public marksTheFilesOnlyTheRepliesCommandsSentTheirOutputToAndKeepsTheMarkOnTheWire(): void {
    const summary = ReplySummary.fromMessage(ReplySummaryTests.message([
      new MessageDetail(0, DetailKind.Command, "$ npm test > probes/timing.log 2>&1", { tool: "Bash", toolUseId: "t1" }, "t"),
      new MessageDetail(1, DetailKind.FileChange, "Changed files", { files: ["/repo/probes/timing.log", "/repo/src.ts"], status: "completed", source: "workingTree",
        changes: [{ path: "/repo/probes/timing.log", kind: "add", diff: "@@ -0,0 +1 @@\n+ok\n", commandOutput: true },
          { path: "/repo/src.ts", kind: "update", diff: "@@ -1 +1 @@\n-a\n+b\n", commandOutput: false }] }, "t")
    ]));
    const restored = ReplySummary.fromJson(summary.toJson());
    const legacy = FileChangeSummary.fromJson({ path: "/repo/a.ts", kind: "update", additions: 1, deletions: 1, hasDiff: true });

    Assert.areEqual("/repo/probes/timing.log:true|/repo/src.ts:false", summary.files.map(t => `${t.path}:${t.commandOutput}`).join("|"));
    Assert.areEqual("/repo/probes/timing.log:true|/repo/src.ts:false", restored.files.map(t => `${t.path}:${t.commandOutput}`).join("|"));
    Assert.isFalse(legacy.commandOutput);
  }

  private static message(details: readonly MessageDetail[]): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new Message("r1", "c1", 1, MessageAuthor.Provider, null, MessageStatus.Completed, details, provenance, "t", "t", "t2");
  }
}
