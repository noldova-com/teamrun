/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { type IToolHandler, MethodFailureException, PermissionDecision, ToolCall, ToolContent, ToolFailureException, ToolResult } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { JsonObject } from "@noldova/context.json";
import { type IGitHubItem, type IGitHubReferences, IssueGiveTool, Resources } from "@noldova/teamrun.runtime";

import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";

@TestClass
export class IssueGiveToolTests {
  private static readonly given: JsonObject = { issue: "https://github.example.com/noldova-com/app/issues/12", teammate_id: "t2" };

  @TestMethod
  public async givesAnOpenIssueOnceItReadItOnItsOwnHost(): Promise<void> {
    const giver = new RecordingGiver();
    const references = new ScriptedReferences(() => Promise.resolve({ kind: "Issue", closedAt: null }));

    const answer = await IssueGiveToolTests.callAsync(giver, references);

    Assert.areEqual("github.example.com noldova-com/app 12", references.asked.join());
    Assert.areEqual("Done.", answer);
    Assert.areEqual(1, giver.calls.length);
  }

  @TestMethod
  public async givesNothingAndSaysWhyWhenTheIssueIsNotThereIsClosedOrIsAPullRequest(): Promise<void> {
    const giver = new RecordingGiver();
    const cases: readonly IssueCase[] = [
      new IssueCase(null, "Nothing was given: noldova-com/app#12 isn't there."),
      new IssueCase({ kind: "Issue", closedAt: 5 }, "Nothing was given: noldova-com/app#12 is closed."),
      new IssueCase({ kind: "PullRequest", closedAt: null }, "Nothing was given: noldova-com/app#12 is a pull request, not an issue.")
    ];

    for (const { item, expected } of cases) {
      const failure = await Assert.throwsAsync(() => IssueGiveToolTests.callAsync(giver, new ScriptedReferences(() => Promise.resolve(item))), ToolFailureException);
      Assert.areEqual(`Refused ${expected}`, `${failure.failure.code} ${failure.failure.message}`);
    }

    Assert.areEqual(0, giver.calls.length);
  }

  @TestMethod
  public async givesAnIssueItCannotReadAndSaysThatWithTheReason(): Promise<void> {
    const giver = new RecordingGiver();
    const hidden = new ScriptedReferences(() => Promise.resolve(null), () => Promise.resolve(false));
    const refusing = new ScriptedReferences(() => Promise.reject(new MethodFailureException(new Failure(FailureCode.Unavailable, "Nobody is signed in to GitHub."))));
    const silent = new ScriptedReferences(signal => new Promise((_, reject) => { signal.addEventListener("abort", () => { reject(new Error("Aborted.")); }); }));

    const answers = [await IssueGiveToolTests.callAsync(giver, refusing), await IssueGiveToolTests.callAsync(giver, null),
      await IssueGiveToolTests.callAsync(giver, silent, 1), await IssueGiveToolTests.callAsync(giver, hidden)];

    Assert.areEqual(JSON.stringify(["Nobody is signed in to GitHub.", "TeamRun's GitHub part isn't on.", "GitHub didn't answer in time.",
      "The repository isn't there, or no GitHub account signed in to TeamRun can read it."]
      .map(t => `Done, but TeamRun couldn't read noldova-com/app#12, so check that it's there: ${t}`)), JSON.stringify(answers));
    Assert.areEqual("github.example.com noldova-com/app 12,github.example.com noldova-com/app", hidden.asked.join());
    Assert.areEqual(4, giver.calls.length);
  }

  @TestMethod
  public async givesNothingWhenTheCallIsWithdrawnOrTheReadFailsUnexpectedly(): Promise<void> {
    const giver = new RecordingGiver();
    const controller = new AbortController();
    const withdrawn = new ScriptedReferences(() => {
      controller.abort(new Error("Withdrawn."));
      return Promise.reject(new MethodFailureException(new Failure(FailureCode.Unavailable, "No answer.")));
    });
    const broken = new ScriptedReferences(() => Promise.reject(new TypeError("Broken.")));

    const stopped = await Assert.throwsAsync(() => IssueGiveToolTests.callAsync(giver, withdrawn, Resources.issueReadTimeout, controller.signal), Error);
    const failed = await Assert.throwsAsync(() => IssueGiveToolTests.callAsync(giver, broken), TypeError);

    Assert.areEqual("Withdrawn. Broken. 0", `${stopped.message} ${failed.message} ${giver.calls.length}`);
  }

  @TestMethod
  public async readsNothingWhenItTakesAnIssueAwayOrTheIssueHasNoAddress(): Promise<void> {
    const giver = new RecordingGiver();
    const references = new ScriptedReferences(() => Promise.resolve(null));
    const tool = new IssueGiveTool(giver, () => references);

    await tool.handleAsync(IssueGiveToolTests.callOf({ issue: "noldova-com/app#12" }));
    await tool.handleAsync(IssueGiveToolTests.callOf({ issue: "the crash", teammate_id: "t2" }));
    await tool.handleAsync(IssueGiveToolTests.callOf({ teammate_id: "t2" }));

    Assert.areEqual("0 3", `${references.asked.length} ${giver.calls.length}`);
  }

  @TestMethod
  public knowsTheGitHubModulesServiceByItsRead(): void {
    const services = [new ScriptedReferences(() => Promise.resolve(null)), { readAsync: 1 }, {}, { readAsync: () => null }, { readAsync: () => null, canReadAsync: 1 }];

    Assert.areEqual("true,false,false,false,false", services.map(t => IssueGiveTool.isGitHubReferences(t)).join());
  }

  private static async callAsync(giver: IToolHandler, references: IGitHubReferences | null, timeout?: number, signal?: AbortSignal): Promise<string> {
    const result = await new IssueGiveTool(giver, () => references, timeout).handleAsync(IssueGiveToolTests.callOf(IssueGiveToolTests.given, signal));
    return result.content.map(t => t.value).join();
  }

  private static callOf(input: JsonObject, signal: AbortSignal = new AbortController().signal): ToolCall {
    return new ToolCall("s1", "c1/t1", {}, input, 30_000, signal, new ScriptedPermissions(() => PermissionDecision.AllowedOnce));
  }
}

class RecordingGiver implements IToolHandler {
  public readonly calls: ToolCall[] = [];

  public handleAsync(call: ToolCall): Promise<ToolResult> {
    this.calls.push(call);
    return Promise.resolve(new ToolResult([ToolContent.fromText("Done.", "teamrun_give_issue")]));
  }
}

class ScriptedReferences implements IGitHubReferences {
  public readonly asked: string[] = [];
  private readonly answer: (signal: AbortSignal) => Promise<IGitHubItem | null>;
  private readonly shows: () => Promise<boolean>;

  public constructor(answer: (signal: AbortSignal) => Promise<IGitHubItem | null>, shows: () => Promise<boolean> = () => Promise.resolve(true)) {
    this.answer = answer;
    this.shows = shows;
  }

  public readAsync(host: string, path: string, number: number, signal: AbortSignal): Promise<IGitHubItem | null> {
    this.asked.push(`${host} ${path} ${number}`);
    return this.answer(signal);
  }

  public canReadAsync(host: string, path: string): Promise<boolean> {
    this.asked.push(`${host} ${path}`);
    return this.shows();
  }
}

class IssueCase {
  public readonly item: IGitHubItem | null;
  public readonly expected: string;

  public constructor(item: IGitHubItem | null, expected: string) {
    this.item = item;
    this.expected = expected;
  }
}
