/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, SharedMcpSelection, SharedMcpValues, TurnMemory, TurnRequest, TurnTools } from "@noldova/teamrun.core";
import { MessageAttachment, RequestedSettings, SharedMcpServerDefinition, SharedMcpTransport } from "@noldova/teamrun.protocol";

@TestClass
export class TurnRequestTests {
  private static readonly requested: RequestedSettings = new RequestedSettings("fake", "fake-large", "high");
  private static readonly memory: TurnMemory = new TurnMemory("D:/data/memory/t1", true, ["D:/profiles/work"]);

  @TestMethod
  public continuesOnlyInTheInterruptedSessionWithoutRepeatingThePrompt(): void {
    const confirm = (): Promise<void> => Promise.resolve();
    const original = TurnRequest.reading(null, "D:/work", "Do this", TurnRequestTests.requested, null, "Full context", confirm);
    const next = original.continueIn("kept");
    const copies = [next, next.withServers(SharedMcpSelection.none), next.withRequested(TurnRequestTests.requested)];

    Assert.isFalse(original.requiresSession);
    Assert.isTrue(copies.every(t => t.requiresSession && t.resumeNativeSessionId === "kept" && t.confirmSending === confirm));
    Assert.areEqual(Resources.continueAfterExit, next.prompt);
    Assert.isNull(next.freshPrompt);
    Assert.areEqual("resumeNativeSessionId", Assert.throws(() => next.withoutSession(), ArgumentException).parameterName);
  }

  @TestMethod
  public holdsWhatAnAdapterNeeds(): void {
    const request = new TurnRequest(null, "D:/work", "Hello", TurnRequestTests.requested, "session-1");

    Assert.isNull(request.provider);
    Assert.areEqual("D:/work", request.workingDirectory);
    Assert.areEqual("Hello", request.prompt);
    Assert.areEqual("fake-large", request.requested.model);
    Assert.areEqual("session-1", request.resumeNativeSessionId);
    Assert.isNull(new TurnRequest(null, "D:/work", "Hello", TurnRequestTests.requested, null).resumeNativeSessionId);
    Assert.isNull(request.resumeAt);
    Assert.isNull(request.command);
    Assert.isNull(request.scratchDirectory);
    Assert.isNull(request.memory);
    Assert.isTrue(request.delegates);
  }

  @TestMethod
  public rejectsBlankTexts(): void {
    Assert.areEqual("workingDirectory", Assert.throws(() => new TurnRequest(null, " ", "Hello", TurnRequestTests.requested, null), ArgumentException).parameterName);
    Assert.areEqual("prompt", Assert.throws(() => new TurnRequest(null, "D:/work", "", TurnRequestTests.requested, null), ArgumentException).parameterName);
    Assert.areEqual("resumeNativeSessionId", Assert.throws(() => new TurnRequest(null, "D:/work", "Hi", TurnRequestTests.requested, " "), ArgumentException).parameterName);
    Assert.throws(() => new TurnRequest(null, "D:/work", "Hi", TurnRequestTests.requested, null, [], " "), ArgumentException);
    Assert.throws(() => new TurnRequest(null, "D:/work", "Hi", TurnRequestTests.requested, null, [], null, " "), ArgumentException);
    Assert.areEqual("resumeAt", Assert.throws(() => new TurnRequest(null, "D:/work", "Hi", TurnRequestTests.requested, "session-1", [], null, null, {}, false, null, [],
      " "), ArgumentException).parameterName);
    Assert.areEqual("command", Assert.throws(() => new TurnRequest(null, "D:/work", "Hi", TurnRequestTests.requested, null, [], null, null, {}, false, null, [], null,
      () => false, undefined, null, false, " "), ArgumentException).parameterName);
    Assert.areEqual("scratchDirectory", Assert.throws(() => new TurnRequest(null, "D:/work", "Hi", TurnRequestTests.requested, null, [], null, null, {}, false, null, [],
      null, () => false, undefined, null, false, null, false, " "), ArgumentException).parameterName);
  }

  @TestMethod
  public leavesOutItsImagesWithALineNamingThemInEachPrompt(): void {
    const notes = new MessageAttachment("notes.txt", "text/plain", 4, "D:/data/notes.txt");
    const chart = new MessageAttachment("chart.png", "image/png", 4, "D:/data/chart.png");
    const photo = new MessageAttachment("b.jpg", "image/jpeg", 4, "D:/data/b.jpg");
    const images = [chart, photo];
    const shared = new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null);
    const request = new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, "session-1", [chart, notes, photo], "Role", "Context and look",
      { TEAMRUN_SENDER_TOKEN: "c1" }, false, null, [shared], "turn-3", () => false, undefined, "Role without tools", false, "/review src", true, "D:/data/scratch/c1",
      [], TurnRequestTests.memory, false);

    const sent = request.withoutImages();

    Assert.areEqual(notes.path, sent.attachments.map(t => t.path).join(","));
    Assert.areEqual(Resources.formatImagesLeftOut("Look", ['"chart.png"', '"b.jpg"']), sent.prompt);
    Assert.areEqual(Resources.formatImagesLeftOut("Context and look", ['"chart.png"', '"b.jpg"']), sent.freshPrompt);
    Assert.areEqual("session-1,turn-3,Role,fake-large,Role without tools,/review src,true,D:/data/scratch/c1", [sent.resumeNativeSessionId, sent.resumeAt,
      sent.instructions, sent.requested.model, sent.instructionsWithoutTools, sent.command, sent.compactsWhenIdle, sent.scratchDirectory].join(","));
    Assert.areEqual(JSON.stringify({ TEAMRUN_SENDER_TOKEN: "c1" }), JSON.stringify(sent.environment));
    Assert.areEqual(TurnRequestTests.memory, sent.memory);
    Assert.isFalse(sent.delegates);
    Assert.areEqual(JSON.stringify([shared.toJson()]), JSON.stringify(sent.sharedServers.map(t => t.toJson())));
    Assert.areEqual(0, new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, null).sharedServers.length);
    Assert.areEqual(0, Object.keys(new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, null).environment).length);
    Assert.isNull(new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, null, images).withoutImages().freshPrompt);
    const files = new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, null, [notes]);
    Assert.areEqual(files, files.withoutImages());
  }

  @TestMethod
  public asksForOtherSettingsKeepingAllElse(): void {
    const tools = new TurnTools({ listToolsAsync: () => Promise.resolve([]), callToolAsync: () => Promise.resolve({}) }, []);
    const shared = new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null);
    const request = new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, "session-1", [], "Role", "Context", { TEAMRUN_SENDER_TOKEN: "c1" }, true, tools,
      [shared], "turn-3", () => false, undefined, "Role without tools", false, "/compact", true, "D:/data/scratch/c1", [], TurnRequestTests.memory, false);

    const sent = request.withRequested(new RequestedSettings("fake", "fake-small", "low", "fast"));

    Assert.areEqual("fake-small,low,fast", [sent.requested.model, sent.requested.effort, sent.requested.speed].join(","));
    Assert.areEqual("D:/work,Look,session-1,turn-3,Role,Context,c1,true,Role without tools,/compact", [sent.workingDirectory, sent.prompt, sent.resumeNativeSessionId,
      sent.resumeAt, sent.instructions, sent.freshPrompt, sent.environment["TEAMRUN_SENDER_TOKEN"], sent.compacts, sent.instructionsWithoutTools, sent.command].join(","));
    Assert.areEqual(tools, sent.tools);
    Assert.isTrue(sent.compactsWhenIdle);
    Assert.areEqual("D:/data/scratch/c1", sent.scratchDirectory);
    Assert.areEqual(TurnRequestTests.memory, sent.memory);
    Assert.isFalse(sent.delegates);
    Assert.isFalse(new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, null).compactsWhenIdle);
    Assert.areEqual(JSON.stringify([shared.toJson()]), JSON.stringify(sent.sharedServers.map(t => t.toJson())));
  }

  @TestMethod
  public asksForAFreshSessionWithTheFreshPromptKeepingAllElse(): void {
    const request = new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, "session-1", [], "Role", "Context and look",
      { TEAMRUN_SENDER_TOKEN: "c1" }, false, null, [], "turn-3", t => t === "t1", undefined, "Role without tools", false, "/review src", true,
      "D:/data/scratch/c1", ["D:/more"], TurnRequestTests.memory, false);

    const fresh = request.withoutSession();

    Assert.isNull(fresh.resumeNativeSessionId);
    Assert.isNull(fresh.resumeAt);
    Assert.areEqual("Context and look", fresh.prompt);
    Assert.areEqual("D:/work,Role,Context and look,c1,Role without tools,/review src,true,D:/data/scratch/c1,D:/more", [fresh.workingDirectory,
      fresh.instructions, fresh.freshPrompt, fresh.environment["TEAMRUN_SENDER_TOKEN"], fresh.instructionsWithoutTools, fresh.command,
      fresh.compactsWhenIdle, fresh.scratchDirectory, ...fresh.extraDirectories].join(","));
    Assert.areEqual(TurnRequestTests.requested, fresh.requested);
    Assert.areEqual(TurnRequestTests.memory, fresh.memory);
    Assert.isFalse(fresh.delegates);
    Assert.isTrue(fresh.adoptSender("t1"));
    Assert.areEqual("Look", new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, "session-1").withoutSession().prompt);
  }

  @TestMethod
  public async takesOtherServersAndSelectsThemInEveryCopyAsync(): Promise<void> {
    const [shared, later] = ["search", "later"].map(t => new SharedMcpServerDefinition(t, SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    Assert.isDefined(shared);
    Assert.isDefined(later);
    const selection = new SharedMcpSelection([later], ["Left out"], new SharedMcpValues(new Map([["later", new Map([["KEY", "saved"]])]])));
    const image = new MessageAttachment("chart.png", "image/png", 4, "D:/data/chart.png");
    const request = new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, "session-1", [image], "Role", "Context", {}, false, null, [shared], null,
      undefined, undefined, null, false, null, false, null, [], null, false, undefined, () => Promise.resolve(selection));

    const sent = request.withServers(selection);
    const selected = await Promise.all([request, sent, request.withRequested(TurnRequestTests.requested), request.withoutSession(), request.withoutImages()]
      .map(t => t.selectServersAsync()));

    Assert.areEqual("later", sent.sharedServers.map(t => t.name).join());
    Assert.areEqual(selection.values, sent.sharedValues);
    Assert.areEqual(JSON.stringify(["Look", "session-1", "Role", "Context", false]),
      JSON.stringify([sent.prompt, sent.resumeNativeSessionId, sent.instructions, sent.freshPrompt, sent.delegates]));
    Assert.isTrue(selected.every(t => t === selection));
    Assert.areEqual(SharedMcpSelection.none, await new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, null).selectServersAsync());
  }

  @TestMethod
  public routesAnAdoptedSenderTokenThroughItsCallbackAndItsCopiesAndRefusesEveryTokenWithoutOne(): void {
    const adopted: string[] = [];
    const image = new MessageAttachment("chart.png", "image/png", 4, "D:/data/chart.png");
    const request = new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, "session-1", [image], null, null, {}, false, null, [], null,
      t => adopted.push(t) > 0);

    const routed = [request.adoptSender("t1"), request.withRequested(TurnRequestTests.requested).adoptSender("t2"), request.withoutImages().adoptSender("t3")];

    Assert.areEqual(JSON.stringify([true, true, true]), JSON.stringify(routed));
    Assert.areEqual("t1,t2,t3", adopted.join(","));
    Assert.isFalse(new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, null).adoptSender("t1"));
  }

  @TestMethod
  public readsWithoutToolsServersOrSecretFilesInEveryCopy(): void {
    const confirm = (): Promise<void> => Promise.resolve();
    const request = TurnRequest.reading(null, "D:/work", "Read", TurnRequestTests.requested, "session-1", "Context and read", confirm);
    const copies = [request, request.withServers(SharedMcpSelection.none), request.withRequested(TurnRequestTests.requested), request.withoutSession()];

    Assert.areEqual("Read,session-1,Context and read,false,true", [request.prompt, request.resumeNativeSessionId, request.freshPrompt, request.delegates,
      copies.every(t => t.leavesSecretFiles)].join(","));
    Assert.isTrue(copies.every(t => t.confirmSending === confirm));
    Assert.isNull(request.tools);
    Assert.areEqual(0, request.sharedServers.length + request.attachments.length + request.extraDirectories.length);
    Assert.isFalse(new TurnRequest(null, "D:/work", "Read", TurnRequestTests.requested, null).leavesSecretFiles);
  }

  @TestMethod
  public answersOnlyFromItsQuestion(): void {
    const request = TurnRequest.answering(null, "D:/empty", "Read this", TurnRequestTests.requested);

    Assert.areEqual("Read this,D:/empty,true,true,true,false", [request.prompt, request.workingDirectory, request.isolated, request.leavesSecretFiles,
      request.requiresCompleteAnswer, request.delegates].join(","));
    Assert.isTrue([request.tools, request.resumeNativeSessionId, request.freshPrompt, request.scratchDirectory].every(t => Object.isNull(t)));
    Assert.areEqual(0, request.sharedServers.length + request.attachments.length + request.extraDirectories.length);
  }

  @TestMethod
  public leavesSecretFilesWithoutItsImagesToo(): void {
    const image = new MessageAttachment("chart.png", "image/png", 4, "D:/data/chart.png");
    const request = new TurnRequest(null, "D:/work", "Look", TurnRequestTests.requested, null, [image], null, null, {}, false, null, [], null, undefined,
      undefined, null, false, null, false, null, [], null, false, undefined, undefined, null, false, true);

    Assert.isTrue(request.withoutImages().leavesSecretFiles);
  }
}
