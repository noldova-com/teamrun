/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import {
  CheckerReach, HeldDatabases, PrivateFolders, type PrivateStanding, ReplyInProgressException, Resources, TurnDetail, TurnOutcome
} from "@noldova/teamrun.core";
import {
  ChatIdParams, ChatMemberModeParams, ChatMemberParams, ChatRewindParams, CheckCandidate, DetailKind, Harness, type Message, MessageIdParams,
  MessageSendParams, PlanWindow, PlanWindowName, ProviderEnabledParams, ProviderKind, TeammateCreateParams, TeammateUpdateParams, type WorkCheck,
  WorkCheckAcceptParams, WorkCheckSendBackParams, WorkCheckStartParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CheckedChat } from "../../fixtures/checked-chat.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { HeldSave } from "../../fixtures/held-save.fixture.js";

@TestClass
export class WorkChecksTests {
  @TestMethod
  public async leavesNoCheckOfAMessageThatARewindRemoves(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([], []);
    const reply = await work.replyAsync();
    await work.checkAsync(reply);
    const sent = (await work.messagesAsync()).at(-1);
    Assert.isDefined(sent);

    await host.engine.rewindAsync(new ChatRewindParams(work.chat.id, sent.id, false));

    Assert.areEqual(0, (await work.listAsync()).checks.length);
    await host.engine.shutdown();
  }

  private static readonly manifest: string = JSON.stringify({ scripts: { build: "tsc", test: "node --test" } });

  @TestMethod
  public async tellsWhatChangedWhenTheCheckerFindsNothing(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();

    const check = await work.checkAsync(reply);

    Assert.areEqual("Done Bob Ada 1 2 0 0", WorkChecksTests.lineOf(check));
    Assert.areEqual("The cart keeps its items. You asked for it.", `${check.what} ${check.why}`);
    Assert.areEqual("Nothing was built or tested.", check.runs.map(t => t.text).join());
    Assert.areEqual("", [...check.limits, ...check.points, check.step, ...(await work.changesAsync(reply)).files].join(""));
    Assert.areEqual(1, (await work.messagesAsync()).length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async asksTheCheckerOnlyToReadWhateverModeItHasHere(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);

    await work.checkAsync(await work.replyAsync());
    const [request] = work.other.requests;
    Assert.isDefined(request);

    Assert.areEqual("read false", `${String(request.requested.mode)} ${request.requested.planFirst}`);
    Assert.areEqual("true false 0 0", [request.leavesSecretFiles, request.delegates, request.sharedServers.length, request.extraDirectories.length].join(" "));
    Assert.isNull(request.tools);
    Assert.areEqual(work.folder, request.workingDirectory);
    Assert.isTrue(request.prompt.includes("Keep the items.") && request.prompt.includes("+two"));
    await host.engine.shutdown();
  }

  @TestMethod
  public async givesTheAuthorOneRoundAndTellsWhatIsLeft(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([CheckedChat.fault, { fault: "It has no name." }], [{ number: 2, fault: "It still has no name." }, { fault: "It is slower now." }]);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(work.chat.id, work.author.id, "edit"));
    const reply = await work.replyAsync();
    work.edit({ "src/cart.ts": "one\ntwo\nthree\n" });
    host.adapter.detailTexts = ["1. Fixed: it keeps the last one\n2. Left: you decide the name"];

    const check = await work.checkAsync(reply);
    const messages = await work.messagesAsync();
    const [, round] = host.adapter.requests;
    const [, again] = work.other.requests;

    Assert.areEqual("Done Bob Ada 1 3 0 3", WorkChecksTests.lineOf(check));
    Assert.areEqual("It still has no name.|you decide the name|null|null;It is slower now.|null|null|null",
      check.points.map(t => [t.text, t.reply, t.path, t.line].map(u => String(u)).join("|")).join(";"));
    Assert.areEqual(2, messages.length);
    Assert.areEqual("Bob", messages[1]?.sender?.name);
    Assert.areEqual("I checked your change and found 2 faults:\n\n1. It loses the last item. (`src/cart.ts`, line 2)\n2. It has no name.",
      CheckedChat.textOf(messages[1]));
    Assert.areEqual("edit", round?.requested.mode);
    Assert.areEqual("session-1", again?.resumeNativeSessionId);
    Assert.isTrue(again?.prompt.includes("+three") === true && !again.prompt.includes("No file changed"));
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("the person", "bypass bypass")
  @TestData("a session outside TeamRun", "edit edit")
  @TestData("an automation", "edit edit")
  public async keepsTheAuthorsRoundWithinTheLimitsOfTheCheckedReply(who: string, expected: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    host.adapter.modeIds = ["edit", "bypass"];
    host.adapter.editsUnaskedModes = ["edit"];
    host.adapter.unrestrictedModes = ["bypass"];
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(work.chat.id, work.author.id, "bypass"));
    work.answer([CheckedChat.fault], []);
    const reply = who === "the person" ? await work.replyAsync() : who === "an automation" ? await work.replyAutomationAsync("edit")
      : await work.replyOutsideAsync();
    work.edit({ "src/cart.ts": "one\ntwo\nthree\n" });
    host.adapter.detailTexts = ["1. Fixed: it keeps the last one"];

    const check = await work.checkAsync(reply);

    Assert.areEqual("Done Bob Ada 1 3 0 1", WorkChecksTests.lineOf(check));
    Assert.areEqual(expected, host.adapter.requests.map(t => t.requested.mode).join(" "));
    await host.engine.shutdown();
  }

  @TestMethod
  public async endsWhenTheAuthorHasNoModeLeftWithinTheAutomationsLimit(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    host.adapter.modeIds = ["edit", "bypass"];
    host.adapter.editsUnaskedModes = ["edit"];
    host.adapter.unrestrictedModes = ["bypass"];
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(work.chat.id, work.author.id, "bypass"));
    work.answer([CheckedChat.fault], []);
    const reply = await work.replyAutomationAsync("edit");
    work.other.holdTurn = () => {
      host.adapter.modeIds = ["bypass"];
      return Promise.resolve();
    };

    const check = await work.checkAsync(reply);

    Assert.areEqual("Failed Ada can't answer now.", `${check.state} ${check.step}`);
    Assert.areEqual(1, host.adapter.requests.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async tellsTheCheckerWhenTheRoundChangedNoFile(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([CheckedChat.fault], []);
    host.adapter.detailTexts = ["1. Fixed: it is fine"];

    const check = await work.checkAsync(await work.replyAsync());

    Assert.areEqual("Done Bob Ada 1 2 0 1", WorkChecksTests.lineOf(check));
    Assert.areEqual(0, check.points.length);
    Assert.isTrue(work.other.requests[1]?.prompt.includes("(No file changed in this round.)") === true);
    await host.engine.shutdown();
  }

  @TestMethod
  public async asksOnceMoreForAnAnswerItCantRead(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.other.turnTexts = [["Looks good."], [CheckedChat.answerOf([], ["Which name?"])], ["Looks good."], ["Still good."]];
    const reply = await work.replyAsync();

    const read = await work.checkAsync(reply);
    work.write({ "src/cart.ts": "other\n" });
    const unread = await work.checkAsync(reply);

    Assert.areEqual("Done Which name?", `${read.state} ${read.unsure.join()}`);
    Assert.areEqual("Please send only the JSON I asked for, in one ```json block, with nothing around it.", work.other.requests[1]?.prompt);
    Assert.areEqual("Failed Bob gave no answer that TeamRun can read.", `${unread.state} ${unread.step}`);
    Assert.areEqual(4, work.other.requests.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async offersOnlyTeammatesWhoseProviderCanCheckAndOtherProvidersFirst(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    const reply = await work.replyAsync();
    const providerId = (await host.providers.listAsync()).find(t => t.kind === "fake")?.id ?? "";
    await host.teammates.createAsync(new TeammateCreateParams("Cy", null, providerId, Harness.Provider, null, null));

    const folderOnly = await work.readAsync(reply);
    host.adapter.checksWith(CheckerReach.Material);
    const both = await work.readAsync(reply);
    work.other.checksWith(CheckerReach.None);
    const fewer = await work.readAsync(reply);
    const kept = await Assert.throwsAsync(() => work.startAsync(reply), ServiceException);
    host.registry.unregister("other");
    const without = await work.readAsync(reply);
    const refused = await Assert.throwsAsync(() => work.startAsync(reply), ServiceException);

    Assert.areEqual("Bob false|Bob false,Cy true|Cy true|Cy true",
      [folderOnly, both, fewer, without].map(t => t.candidates.map(u => `${u.name} ${u.isSameProvider}`).join()).join("|"));
    Assert.areEqual(work.other.descriptor.displayName, both.candidates[0]?.provider);
    Assert.areEqual(`TeamRun can't keep ${work.other.descriptor.displayName} from reading private files, so it can't check this work.`, kept.message);
    Assert.areEqual("This teammate can't check the work now.", refused.message);
    Assert.areEqual(0, work.other.requests.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async saysInOneSentenceThatNobodyCanCheck(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    const reply = await work.replyAsync();

    work.other.checksWith(CheckerReach.None);
    const none = await work.readAsync(reply);
    host.registry.unregister("other");
    const nobody = await work.readAsync(reply);

    Assert.areEqual("TeamRun can't keep the providers of your other teammates from reading private files, so none of them can check this work.", none.refusal);
    Assert.areEqual("Checking needs another teammate who can answer now.", nobody.refusal);
    Assert.areEqual(0, none.candidates.length + nobody.candidates.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async givesACheckerWithoutTheFolderTheWholeChangeEachTime(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.other.checksWith(CheckerReach.Material);
    work.other.runsIsolated();
    work.other.turnTexts = [["Looks good."], [CheckedChat.answerOf([CheckedChat.fault])], [CheckedChat.answerOf([])]];
    const reply = await work.replyAsync();
    work.edit({ "src/cart.ts": "one\ntwo\nthree\n" });

    const check = await work.checkAsync(reply);
    const { requests } = work.other;

    Assert.areEqual("Done 3", `${check.state} ${requests.length}`);
    Assert.isTrue(requests.every(t => t.isolated && t.leavesSecretFiles && Object.isNull(t.tools) && Object.isNull(t.resumeNativeSessionId)
      && Object.isNull(t.requested.mode) && t.sharedServers.length + t.extraDirectories.length === 0));
    Assert.isTrue(requests.every(t => t.workingDirectory !== work.folder && existsSync(t.workingDirectory) && readdirSync(t.workingDirectory).length === 0));
    Assert.areEqual("true true true", requests.map(t => t.prompt.includes("+two")).join(" "));
    Assert.isTrue(requests[2]?.prompt.includes("+three") === true);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("the first reading", "asked again", 1)
  @TestData("the first reading", "waiting for its provider", 0)
  @TestData("the second reading", "asked again", 2)
  @TestData("the second reading", "waiting for its provider", 1)
  public async asksNothingMoreOnceTheProviderCantCheckMeanwhile(step: string, when: string, turns: number): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    const isSecond = step === "the second reading";
    work.other.turnTexts = [...isSecond ? [[CheckedChat.answerOf([CheckedChat.fault])]] : [], ["Looks good."], [CheckedChat.answerOf([])]];
    const reply = await work.replyAsync();
    const usingAsync = host.registry.usingAsync.bind(host.registry);
    if (when === "asked again")
      work.other.holdTurn = () => Promise.resolve(work.other.requests.length === turns ? work.other.checksWith(CheckerReach.None) : undefined);
    else
      host.registry.usingAsync = (adapter, ask, signal) => usingAsync(adapter, () => {
        if (adapter === work.other && work.other.requests.length === turns)
          work.other.checksWith(CheckerReach.None);
        return ask();
      }, signal);

    const check = await work.checkAsync(reply);

    Assert.areEqual(`${step}, ${when}: Failed TeamRun can't keep ${check.provider} from reading private files, so it can't check this work. ${turns}`,
      `${step}, ${when}: ${check.state} ${check.step} ${work.other.requests.length}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async endsWhenTheProviderRunsNoTurnWithoutTheFolder(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.other.checksWith(CheckerReach.Material);

    const check = await work.checkAsync(await work.replyAsync());

    Assert.areEqual(`Failed TeamRun can't keep ${check.provider} from reading private files, so it can't check this work.`, `${check.state} ${check.step}`);
    Assert.areEqual(0, work.other.requests.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async runsOnlyTheCommandsThePersonAgreedToAndRemembersThem(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.write({ "package.json": WorkChecksTests.manifest });
    work.answer([], [], []);
    const reply = await work.replyAsync();
    const first = await work.readAsync(reply);
    const old = await work.startOfAsync(reply, true, "old");
    const outdated = await Assert.throwsAsync(() => host.engine.startWorkCheckAsync(old), ServiceException);
    const untrusted = await work.readAsync(reply);

    await work.startAsync(reply, true);
    await work.untilAsync("The build", () => host.commands.started.length === 1);
    host.commands.started[0]?.end(0);
    await work.untilAsync("The tests", () => host.commands.started.length === 2);
    const during = await work.checkOfAsync(reply);
    host.commands.started[1]?.end(0);
    const check = await work.endedAsync(reply);
    const trusted = await work.readAsync(reply);
    work.write({ "package.json": JSON.stringify({ scripts: { build: "tsc && other" } }) });
    const changed = await work.readAsync(reply);

    Assert.areEqual("npm run build,npm test false", `${first.commands.join()} ${first.isTrusted}`);
    Assert.areEqual("The commands for the build and the tests or their folder changed. Please look at them again.", outdated.message);
    Assert.areEqual("false true false", [untrusted, trusted, changed].map(t => t.isTrusted).join(" "));
    Assert.areEqual("Running The tests run now.", `${during.state} ${during.runs.map(t => t.text).join()}`);
    Assert.areEqual("Passed The build and the tests passed.", check.runs.map(t => `${t.state} ${t.text}`).join());
    await host.engine.shutdown();
  }

  @TestMethod
  public async asksAgainForTheSameCommandsOnceTheFolderLeadsElsewhere(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.write({ "package.json": JSON.stringify({ scripts: { build: "tsc" } }) });
    work.answer([], [], []);
    const reply = await work.replyAsync();
    await work.startAsync(reply, true);
    await work.untilAsync("The build", () => host.commands.started.length === 1);
    host.commands.started[0]?.end(0);
    await work.endedAsync(reply);
    const agreed = await work.readAsync(reply);
    const start = await work.startOfAsync(reply, true);
    cpSync(work.folder, `${work.folder}-other`, { recursive: true });
    renameSync(work.folder, `${work.folder}-first`);
    symlinkSync(`${work.folder}-other`, work.folder, "junction");

    const moved = await work.readAsync(reply);
    const refused = await Assert.throwsAsync(() => host.engine.startWorkCheckAsync(start), ServiceException);

    Assert.areEqual("true false", `${agreed.isTrusted} ${moved.isTrusted}`);
    Assert.areEqual(`${agreed.commands.join()} true`, `${moved.commands.join()} ${moved.commandsKey !== agreed.commandsKey}`);
    Assert.areEqual("The commands for the build and the tests or their folder changed. Please look at them again.", refused.message);
    Assert.areEqual(1, host.commands.started.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async readsTheCheckedFilesOnlyWhenAskedWhatChanged(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    const missing = await Assert.throwsAsync(() => work.changesAsync(reply), ServiceException);
    await work.checkAsync(reply);
    let files = 0;
    using _ = new HeldDatabases(() => {
      files++;
      return [];
    });

    const listed = (await work.listAsync()).checks.length;
    const readForTheList = files;
    await work.changesAsync(reply);

    Assert.areEqual("NotFound 1 0 1", [missing.info.name, listed, readForTheList, files].join(" "));
    await host.engine.shutdown();
  }

  @TestMethod
  public async acceptsChangedFilesOnlyAsThePersonSawThem(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    const { at } = await work.checkAsync(reply);
    work.write({ "src/cart.ts": "other\n" });

    const unseen = await work.acceptAsync(reply);
    const kept = (await work.checkOfAsync(reply)).state;
    const seen = await work.changesAsync(reply);
    work.write({ "src/cart.ts": "another\n" });
    const changedAgain = await work.acceptAsync(reply, seen.filesKey);
    const accepted = await work.acceptAsync(reply, changedAgain?.filesKey);

    Assert.areEqual(`${reply.id} ${at} src/cart.ts`, `${unseen?.messageId} ${unseen?.at} ${unseen?.files.join()}`);
    Assert.areEqual(`Done ${seen.filesKey} src/cart.ts`, `${kept} ${unseen?.filesKey} ${changedAgain?.files.join()}`);
    Assert.areNotEqual(seen.filesKey, changedAgain?.filesKey);
    Assert.areEqual("null Accepted", `${accepted} ${(await work.checkOfAsync(reply)).state}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async acceptsNothingWhileTheFolderCantBeRead(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    await work.checkAsync(reply);
    renameSync(work.folder, `${work.folder}-away`);

    const refused = [await Assert.throwsAsync(() => work.changesAsync(reply), ServiceException),
      await Assert.throwsAsync(() => work.acceptAsync(reply), ServiceException)];
    renameSync(`${work.folder}-away`, work.folder);

    Assert.areEqual("The files can't be read now.|The files can't be read now.", refused.map(t => t.message).join("|"));
    Assert.areEqual("Done", (await work.checkOfAsync(reply)).state);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("a link to a folder", " shared", "shared")
  @TestData("a file that became a folder", "src/cart.ts src/cart.ts", "")
  @TestData("a file that couldn't be read at the check either", " src/cart.ts", "src/cart.ts")
  public async acceptsAPathThatHoldsNothingToReadOnceItWasNamed(what: string, named: string, limited: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const file = join(work.folder, "src/cart.ts");
    const reply = await work.replyAsync({ "src/cart.ts": "one\ntwo\n" }, what === "a link to a folder" ? { shared: "src" } : {});
    using _ = new HeldDatabases(() => what === "a file that couldn't be read at the check either" ? [file] : []);
    const { limits } = await work.checkAsync(reply);
    if (what === "a file that became a folder") {
      rmSync(file);
      mkdirSync(file);
    }

    const unseen = await work.acceptAsync(reply);
    const { state } = await work.checkOfAsync(reply);
    const accepted = await work.acceptAsync(reply, unseen?.filesKey);

    Assert.areEqual(`${named} Done null Accepted`,
      `${unseen?.files.join()} ${unseen?.uncompared.join()} ${state} ${accepted} ${(await work.checkOfAsync(reply)).state}`);
    Assert.areEqual(limited === "" ? "" : `Can't be compared: ${limited}. Later changes there may go undetected.`,
      limits.filter(t => t.startsWith("Can't be compared")).join());
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("a link to a folder", "shared", "nothing")
  @TestData("a link to a folder", "shared", "a file in it")
  @TestData("a link to a folder", "shared", "the folder it leads to")
  @TestData("a file it can't read", "src/cart.ts", "nothing")
  @TestData("a file it can't read", "src/cart.ts", "its text")
  public async saysThatAPathCantBeComparedWhetherItChangedOrNot(what: string, named: string, changed: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync({ "src/cart.ts": "one\ntwo\n", "other/cart.ts": "one\n" }, what === "a link to a folder" ? { shared: "src" } : {});
    using _ = new HeldDatabases(() => what === "a file it can't read" ? [join(work.folder, "src/cart.ts")] : []);
    const { limits } = await work.checkAsync(reply);
    const before = await work.changesAsync(reply);
    if (changed === "a file in it")
      work.write({ "src/new.ts": "three\n" });
    if (changed === "its text")
      work.write({ "src/cart.ts": "three\n" });
    if (changed === "the folder it leads to") {
      unlinkSync(join(work.folder, "shared"));
      symlinkSync(join(work.folder, "other"), join(work.folder, "shared"), "junction");
    }

    const now = await work.changesAsync(reply);

    Assert.areEqual(` ${named}| ${named}`, [before, now].map(t => `${t.files.join()} ${t.uncompared.join()}`).join("|"));
    Assert.areEqual(before.filesKey, now.filesKey);
    Assert.isTrue(limits.includes(`Can't be compared: ${named}. Later changes there may go undetected.`));
    await host.engine.shutdown();
  }

  @TestMethod
  public async comparesAFileThatWasGoneAtTheCheckLikeAnyOther(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    work.write({ "src/old.ts": "zero\n" });
    const reply = await work.replyAsync({ "src/cart.ts": "one\ntwo\n", "src/old.ts": "one\n" });
    rmSync(join(work.folder, "src/old.ts"));
    const { limits } = await work.checkAsync(reply);

    const gone = await work.changesAsync(reply);
    work.write({ "src/old.ts": "one\n" });
    const back = await work.changesAsync(reply);

    Assert.areEqual(" |src/old.ts ", [gone, back].map(t => `${t.files.join()} ${t.uncompared.join()}`).join("|"));
    Assert.isFalse(limits.some(t => t.startsWith("Can't be compared")));
    await host.engine.shutdown();
  }

  @TestMethod
  public async acceptsNothingWhileACheckedFileCantBeRead(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    await work.checkAsync(reply);
    work.write({ "src/cart.ts": "other\n" });
    const seen = await work.changesAsync(reply);
    const refused: ServiceException[] = [];
    {
      using _ = new HeldDatabases(() => [join(work.folder, "src/cart.ts")]);
      refused.push(await Assert.throwsAsync(() => work.changesAsync(reply), ServiceException));
      work.write({ "src/cart.ts": "another\n" });
      refused.push(await Assert.throwsAsync(() => work.acceptAsync(reply, seen.filesKey), ServiceException));
    }
    const { state } = await work.checkOfAsync(reply);
    const now = await work.acceptAsync(reply, seen.filesKey);
    const accepted = await work.acceptAsync(reply, now?.filesKey);

    Assert.areEqual("The files can't be read now.|The files can't be read now.", refused.map(t => t.message).join("|"));
    Assert.areEqual("Done src/cart.ts null Accepted", `${state} ${now?.files.join()} ${accepted} ${(await work.checkOfAsync(reply)).state}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async checksTheSameChangeOnceAndAChangedOneAgain(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([], []);
    const reply = await work.replyAsync();
    await work.checkAsync(reply);

    const same = await Assert.throwsAsync(() => work.startAsync(reply), ServiceException);
    await work.acceptAsync(reply);
    const accepted = await Assert.throwsAsync(() => work.startAsync(reply), ServiceException);
    const state = (await work.checkOfAsync(reply)).state;
    work.write({ "src/cart.ts": "other\n" });
    const { files } = await work.changesAsync(reply);
    const again = await work.checkAsync(reply);

    Assert.areEqual("This change is checked already.|This change is checked already.", `${same.message}|${accepted.message}`);
    Assert.areEqual("Accepted src/cart.ts Done", `${state} ${files.join()} ${again.state}`);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("provider")
  @TestData("model")
  public async sendsNothingWhenTheCheckerAnswersOtherwiseThanItWasShown(what: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    const { runsCommands, commandsKey, checker: { teammateId, name, provider, isSameProvider, providerId, model } } = await work.startOfAsync(reply);
    const shown = new CheckCandidate(teammateId, name, provider, isSameProvider, what === "provider" ? "before" : providerId,
      what === "model" ? "before" : model);

    const refused = await Assert.throwsAsync(() => host.engine.startWorkCheckAsync(new WorkCheckStartParams(reply.id, shown, runsCommands, commandsKey)),
      ServiceException);

    Assert.areEqual("Conflict Bob answers with another provider or model now. Please choose again.", `${refused.info.name} ${refused.message}`);
    Assert.areEqual("0 0", `${work.other.requests.length} ${(await work.listAsync()).checks.length}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async acceptsAndSendsBackOnlyTheCheckThatWasShown(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([], []);
    const reply = await work.replyAsync();
    const { at } = await work.checkAsync(reply);
    work.write({ "src/cart.ts": "other\n" });
    const newer = await work.checkAsync(reply);

    const refused = [await Assert.throwsAsync(() => host.engine.acceptWorkCheckAsync(new WorkCheckAcceptParams(reply.id, at)), ServiceException),
      await Assert.throwsAsync(() => host.engine.sendWorkBackAsync(new WorkCheckSendBackParams(reply.id, at, "Please finish it.")), ServiceException)];
    const kept = await work.checkOfAsync(reply);
    await work.acceptAsync(reply);

    Assert.areEqual("Conflict Conflict", refused.map(t => t.info.name).join(" "));
    Assert.areEqual("A newer check took this one's place. Please look at it first.", refused[0]?.message);
    Assert.areEqual(`Done ${newer.at} Accepted`, `${kept.state} ${kept.at} ${(await work.checkOfAsync(reply)).state}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async startsOneCheckWhenItIsAskedForTwiceAtOnce(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();

    const starts = await Promise.allSettled([work.startAsync(reply), work.startAsync(reply)]);
    const busy = await Assert.throwsAsync(() => work.acceptAsync(reply), ServiceException);
    await work.endedAsync(reply);

    Assert.areEqual("fulfilled,rejected", starts.map(t => t.status).sort().join());
    Assert.areEqual("The check still runs.", starts.flatMap(t => t.status === "rejected" && t.reason instanceof Error ? [t.reason.message] : []).join());
    Assert.areEqual("The check still runs.", busy.message);
    Assert.areEqual(1, work.other.requests.length);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("the first reading")
  @TestData("the round")
  @TestData("the second reading")
  @TestData("the build")
  @TestData("the tests")
  public async stopsAtEveryStepAndLeavesNothingRunning(step: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    const reply = await WorkChecksTests.reachAsync(work, step);

    await host.engine.stopWorkCheckAsync(new MessageIdParams(reply.id));
    const check = await work.checkOfAsync(reply);
    await host.engine.stopWorkCheckAsync(new MessageIdParams(reply.id));

    Assert.areEqual(`${step}: Stopped It was stopped. 0`, `${step}: ${check.state} ${check.step} ${check.runs.length}`);
    Assert.areEqual(host.commands.started.length === 0 ? 0 : 1, host.commands.started.at(-1)?.stops ?? 0);
    Assert.areEqual(0, host.engine.activeRunCount);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("the first reading")
  @TestData("the round")
  @TestData("the second reading")
  @TestData("the build")
  @TestData("the tests")
  public async endsWithTeamRunAtEveryStepAndSaysSoAfterwards(step: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    const reply = await WorkChecksTests.reachAsync(work, step);

    await host.engine.shutdown();
    const check = await work.checkOfAsync(reply);
    const refused = await Assert.throwsAsync(() => work.startAsync(reply), ServiceException);

    Assert.areEqual(`${step}: Stopped TeamRun was closed during it.`, `${step}: ${check.state} ${check.step}`);
    Assert.areEqual(host.commands.started.length === 0 ? 0 : 1, host.commands.started.at(-1)?.stops ?? 0);
    Assert.areEqual("TeamRun holds all teammates now, so no check can start.", refused.message);
  }

  @TestMethod
  public async tellsThatTeamRunWasClosedWhenItEndedWithoutAWord(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    const check = await work.checkAsync(reply);
    const json = JSON.stringify({ check: { ...check.toJson(), state: "Running" }, folder: work.folder, marks: [], open: [] });
    await WorkChecksTests.executeAsync(host, "UPDATE workChecks SET json = ?", [json]);

    const found = await work.checkOfAsync(reply);

    Assert.areEqual("Failed TeamRun was closed during it.", `${found.state} ${found.step}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async tellsTheEndOfACheckThatEndsWhileTheListIsRead(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    const check = await work.checkAsync(reply);
    const saveAsync = (state: string): Promise<void> => WorkChecksTests.executeAsync(host, "UPDATE workChecks SET json = ?",
      [JSON.stringify({ check: { ...check.toJson(), state }, folder: work.folder, marks: [], open: [] })]);
    await saveAsync("Running");
    const { connection } = host.context.database;
    const queryAsync = connection.queryAsync.bind(connection);
    connection.queryAsync = async statement => {
      const rows = await queryAsync(statement);
      if (statement.text.startsWith("SELECT json FROM workChecks WHERE chatId"))
        await saveAsync("Done");
      return rows;
    };

    const found = await work.checkOfAsync(reply);

    Assert.areEqual(`Done ${check.step}`, `${found.state} ${found.step}`);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("the first reading")
  @TestData("the second reading")
  @TestData("the build")
  @TestData("the tests")
  public async endsBeforeARewindAndLeavesNothingBehind(step: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    await WorkChecksTests.reachAsync(work, step);
    const [asked] = await work.messagesAsync();
    Assert.isDefined(asked);
    const turns = host.adapter.requests.length;

    await host.engine.rewindAsync(new ChatRewindParams(work.chat.id, asked.id, true));
    await host.engine.waitForIdle();

    Assert.areEqual(`${step}: 0 0 false`, `${step}: ${[(await work.messagesAsync()).length, (await work.listAsync()).checks.length,
      existsSync(join(work.folder, "src/cart.ts"))].join(" ")}`);
    Assert.areEqual(turns, host.adapter.requests.length);
    Assert.areEqual(host.commands.started.length === 0 ? 0 : 1, host.commands.started.at(-1)?.stops ?? 0);
    await host.engine.shutdown();
  }

  @TestMethod
  public async goesOnWhenARewindIsRefusedDuringTheRound(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    const reply = await WorkChecksTests.reachAsync(work, "the round");

    await Assert.throwsAsync(() => host.engine.rewindAsync(new ChatRewindParams(work.chat.id, reply.id, false)), ReplyInProgressException);

    Assert.areEqual("Running", (await work.checkOfAsync(reply)).state);
    await host.engine.shutdown();
  }

  @TestMethod
  public async changesNoCheckWhileTheChatGoesBack(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    await work.checkAsync(reply);
    work.write({ "src/cart.ts": "other\n" });
    const refused: string[] = [];
    const listAsync = host.messages.listOutlinesAsync.bind(host.messages);
    host.messages.listOutlinesAsync = async (...params: Parameters<typeof listAsync>) => {
      for (const changeAsync of refused.length > 0 ? [] : [() => work.startAsync(reply), () => work.acceptAsync(reply),
        () => work.sendBackAsync(reply)])
        refused.push((await Assert.throwsAsync(changeAsync, ServiceException)).message);
      return listAsync(...params);
    };

    await host.engine.rewindAsync(new ChatRewindParams(work.chat.id, reply.id, false));

    Assert.areEqual(Array.from({ length: 3 }, () => "The chat goes back to an earlier message now. Try again when it has.").join("|"), refused.join("|"));
    Assert.areEqual(0, (await work.listAsync()).checks.length);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("Start")
  @TestData("Accept")
  public async savesNoCheckWhenItsWaitEndsAfterTheChatWentBack(press: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    const accepting = new WorkCheckAcceptParams(reply.id, press === "Accept" ? (await work.checkAsync(reply)).at : reply.createdAt);
    const params = await work.startOfAsync(reply);
    const waits = Promise.withResolvers<void>();
    const wentBack = Promise.withResolvers<void>();
    work.other.checkerReachAsync = async () => {
      waits.resolve();
      await wentBack.promise;
      return CheckerReach.Folder;
    };
    const { connection } = host.context.database;
    const queryAsync = connection.queryAsync.bind(connection);
    const pressed: Promise<unknown>[] = [];
    const listAsync = host.messages.listOutlinesAsync.bind(host.messages);
    host.messages.listOutlinesAsync = async (...outline: Parameters<typeof listAsync>) => {
      host.messages.listOutlinesAsync = listAsync;
      connection.queryAsync = async statement => {
        const rows = await queryAsync(statement);
        if (press === "Accept" && statement.text.startsWith("SELECT json FROM workChecks WHERE messageId")) {
          waits.resolve();
          await wentBack.promise;
        }
        return rows;
      };
      const pressing = press === "Start" ? host.engine.startWorkCheckAsync(params) : host.engine.acceptWorkCheckAsync(accepting);
      pressed.push(pressing);
      await Promise.race([waits.promise, pressing.then(() => undefined, () => undefined)]);
      return listAsync(...outline);
    };

    await host.engine.rewindAsync(new ChatRewindParams(work.chat.id, reply.id, false));
    connection.queryAsync = queryAsync;
    wentBack.resolve();
    const refused = await Assert.throwsAsync(() => Promise.all(pressed), ServiceException);

    Assert.areEqual(press === "Start" ? "The chat goes back to an earlier message now. Try again when it has." : Resources.formatMessageNotFound(reply.id),
      refused.message);
    Assert.areEqual(0, (await work.listAsync()).checks.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async asksTheAuthorNothingWhenItIsStoppedWhileTheRequestIsSaved(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([CheckedChat.fault]);
    const reply = await work.replyAsync();
    using held = new HeldSave(host.context.database.connection, "INSERT INTO messages");
    await work.startAsync(reply);
    await held.reached.promise;

    await host.engine.stopWorkCheckAsync(new MessageIdParams(reply.id));
    held.release();
    const check = await work.checkOfAsync(reply);
    await host.engine.shutdown();

    Assert.areEqual("Stopped It was stopped.", `${check.state} ${check.step}`);
    Assert.areEqual("1 1", `${(await work.messagesAsync()).length} ${host.adapter.requests.length}`);
  }

  @TestMethod
  @TestData("stopped", "Stopped")
  @TestData("without an answer", "Failed")
  @TestData("cut off by TeamRun's end", "Failed")
  public async acceptsNoUnfinishedCheckAndStartsAnotherAfterIt(what: string, state: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    const reply = await work.replyAsync();
    work.other.holdUntilAbort = what === "stopped";
    await work.startAsync(reply);
    if (what === "stopped")
      await host.engine.stopWorkCheckAsync(new MessageIdParams(reply.id));
    const ended = await work.endedAsync(reply);
    if (what === "cut off by TeamRun's end")
      await WorkChecksTests.executeAsync(host, "UPDATE workChecks SET json = ?",
        [JSON.stringify({ check: { ...ended.toJson(), state: "Running" }, folder: work.folder, marks: [], open: [] })]);
    const found = await work.checkOfAsync(reply);

    const refused = await Assert.throwsAsync(() => work.acceptAsync(reply), ServiceException);
    work.other.holdUntilAbort = false;
    work.write({ "src/cart.ts": "other\n" });
    work.other.detailTexts = [CheckedChat.answerOf([])];
    const again = await work.checkAsync(reply);

    Assert.areEqual(`${what}: ${state} The check didn't finish, so there is nothing to accept. Done`,
      `${what}: ${found.state} ${refused.message} ${again.state}`);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("sent back", "INSERT INTO messages")
  @TestData("accepted", "INSERT INTO workChecks")
  public async keepsTheNewCheckThatIsStartedWhileTheOldOneIsChanged(what: string, statement: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([], []);
    const reply = await work.replyAsync();
    const old = await work.checkAsync(reply);
    work.write({ "src/cart.ts": "other\n" });
    const start = await work.startOfAsync(reply, false, "");
    const { filesKey } = await work.changesAsync(reply);
    using held = new HeldSave(host.context.database.connection, statement);
    const order: string[] = [];

    const changing = (what === "accepted" ? host.engine.acceptWorkCheckAsync(new WorkCheckAcceptParams(reply.id, old.at, filesKey))
      : host.engine.sendWorkBackAsync(new WorkCheckSendBackParams(reply.id, old.at, "Please finish it."))).then(() => order.push(what));
    await held.reached.promise;
    const starting = host.engine.startWorkCheckAsync(start).then(() => order.push("started"));
    held.release();
    await Promise.all([changing, starting]);
    const check = await work.endedAsync(reply);

    Assert.areEqual(`${what},started`, order.join());
    Assert.areEqual("Done true", `${check.state} ${check.at > old.at}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async sendsWorkBackOnlyToItsAuthorWhoeverTheWordsName(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    await work.checkAsync(reply);

    await work.sendBackAsync(reply, "Please check with @Bob");
    await host.engine.waitForIdle();
    const sent = (await work.messagesAsync()).at(-1);

    Assert.areEqual("Please check with @Bob 0", `${CheckedChat.textOf(sent)} ${sent?.mentions.length}`);
    Assert.areEqual("2 1", `${host.adapter.requests.length} ${work.other.requests.length}`);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("before the first reading", "another provider", 0)
  @TestData("before the first reading", "another account", 0)
  @TestData("before the first reading", "another model", 0)
  @TestData("before it is asked again", "another provider", 1)
  @TestData("before it is asked again", "another account", 1)
  @TestData("before it is asked again", "another model", 1)
  @TestData("during the round", "another provider", 1)
  @TestData("during the round", "another account", 1)
  @TestData("during the round", "another model", 1)
  public async endsWhenTheCheckerMovedToAnotherProviderAccountOrModel(when: string, to: string, readings: number): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([CheckedChat.fault], []);
    if (when === "before it is asked again")
      work.other.turnTexts = [["I looked."], [CheckedChat.answerOf([])]];
    const reply = await work.replyAsync();
    const third = new FakeProviderAdapter("third");
    third.descriptor = ProviderKind.fromJson({ ...third.descriptor.toJson(), displayName: "Third provider" });
    third.modeIds = ["read"];
    third.readOnlyModes = ["read"];
    third.explorerMode = "read";
    third.checksWith(CheckerReach.Folder);
    host.registry.register(third);
    const { id } = await host.createProviderAsync(to === "another provider" ? "third" : "other", "Third");
    const move = to === "another model" ? TeammateUpdateParams.of(work.checker.id, { model: "small" }, work.checker.providerId)
      : TeammateUpdateParams.of(work.checker.id, { providerId: id });
    const moveAsync = (): Promise<unknown> => host.teammates.updateAsync(move);
    const findAsync = host.messages.findAsync.bind(host.messages);
    if (when === "during the round")
      host.adapter.steps = [moveAsync];
    if (when === "before it is asked again")
      work.other.steps = [moveAsync];
    if (when === "before the first reading")
      host.messages.findAsync = async (...params: Parameters<typeof findAsync>) => {
        if (params[0] === reply.inReplyTo)
          await moveAsync();
        return findAsync(...params);
      };

    const check = await work.checkAsync(reply);

    Assert.areEqual(`${when}: Failed Bob answers with another provider or model now. Start the check again if that one may read the change.`,
      `${when}: ${check.state} ${check.step}`);
    Assert.areEqual(`${readings} 0`, `${work.other.requests.length} ${third.requests.length}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async stopsWithAllAgentsAndStartsNoneUntilTheyGoOn(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    const reply = await WorkChecksTests.reachAsync(work, "the first reading");

    await host.engine.stopAgentsAsync();
    const stopped = await work.checkOfAsync(reply);
    const held = await work.readAsync(reply);
    await host.engine.resumeAgentsAsync();
    const free = await work.readAsync(reply);

    Assert.areEqual("Stopped It was stopped.", `${stopped.state} ${stopped.step}`);
    Assert.areEqual("TeamRun holds all teammates now, so no check can start.|null", `${String(held.refusal)}|${String(free.refusal)}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async refusesAStartThatComesAsAllAgentsStop(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    const reply = await work.replyAsync();
    const start = await work.startOfAsync(reply);
    const listAsync = host.teammates.listAsync.bind(host.teammates);
    host.teammates.listAsync = async (...params: Parameters<typeof listAsync>) => {
      const listed = await listAsync(...params);
      host.engine.prepareUpdate();
      return listed;
    };

    const refused = await Assert.throwsAsync(() => host.engine.startWorkCheckAsync(start), ServiceException);

    Assert.areEqual("TeamRun holds all teammates now, so no check can start.", refused.message);
    Assert.areEqual(0, (await work.listAsync()).checks.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async saysWhyAnUnfinishedReplyOrOneWithoutKeptFilesCantBeChecked(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(work.chat.id, "Begin.", null, null, [], [], work.author.id));
    const [open] = sent.replies;
    Assert.isDefined(open);
    const running = await work.readAsync(open);
    await host.engine.cancelAsync(new MessageIdParams(open.id));
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = false;
    const reply = await work.replyAsync();
    host.messages.findCheckpointAsync = () => Promise.resolve(null);
    const gone = await work.readAsync(reply);

    Assert.areEqual("The reply is still being written.", running.refusal);
    Assert.areEqual("The files from before this reply weren't kept, so TeamRun can't tell what changed.", gone.refusal);
    await host.engine.shutdown();
  }

  @TestMethod
  public async offersNoWorkOfAPrivateFolderAndAsksAboutOneThatLeftTheList(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    const file = join(host.directory.home, "private-folders.json");
    WorkChecksTests.writeList(file, [work.folder]);
    const hidden = [String((await work.listAsync()).isOffered), String((await work.readAsync(reply)).refusal)];
    WorkChecksTests.writeList(file, []);
    const asked = await work.readAsync(reply);
    const isAskedOffered = (await work.listAsync()).isOffered;
    const refused = await Assert.throwsAsync(() => work.startAsync(reply), ServiceException);
    for (const folder of asked.goneFolders)
      await host.engine.keepPrivateFolderAsync(folder);
    const kept = (await work.listAsync()).isOffered;
    WorkChecksTests.writeList(file, []);
    for (const folder of (await work.readAsync(reply)).goneFolders)
      await host.engine.freePrivateFolderAsync(folder);
    const freed = await work.readAsync(reply);
    writeFileSync(file, "half");
    const unreadable = await work.readAsync(reply);
    const isUnreadableOffered = (await work.listAsync()).isOffered;

    Assert.areEqual("false|This folder is private, so TeamRun doesn't offer its work to another teammate.", hidden.join("|"));
    Assert.areEqual(`This folder was private. Is that no longer so? ${work.folder}`, `${String(asked.refusal)} ${asked.goneFolders.map(t => t.folder).join()}`);
    Assert.areEqual(asked.refusal, refused.message);
    Assert.areEqual("true false null", `${isAskedOffered} ${kept} ${String(freed.refusal)}`);
    Assert.areEqual("TeamRun can't read which folders are private, so it doesn't offer this work to another teammate. true",
      `${String(unreadable.refusal)} ${isUnreadableOffered}`);
    Assert.areEqual(0, work.other.requests.length);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("the first reading", "asked again", 1)
  @TestData("the first reading", "waiting for its provider", 0)
  @TestData("the first reading", "starting its program", 0)
  @TestData("the second reading", "asked again", 2)
  @TestData("the second reading", "waiting for its provider", 1)
  @TestData("the second reading", "starting its program", 1)
  public async asksTheCheckerNothingMoreOnceTheFolderIsPrivateMeanwhile(step: string, when: string, turns: number): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    const isSecond = step === "the second reading";
    work.other.turnTexts = [...isSecond ? [[CheckedChat.answerOf([CheckedChat.fault])]] : [], ["Looks good."], [CheckedChat.answerOf([])]];
    const reply = await work.replyAsync();
    const hide = (): void => WorkChecksTests.writeList(join(host.directory.home, "private-folders.json"), [work.folder]);
    const usingAsync = host.registry.usingAsync.bind(host.registry);
    if (when === "asked again")
      work.other.holdTurn = () => Promise.resolve(work.other.requests.length === turns ? hide() : undefined);
    else if (when === "starting its program")
      work.other.holdStart = () => Promise.resolve(work.other.requests.length === turns ? hide() : undefined);
    else
      host.registry.usingAsync = (adapter, ask, signal) => usingAsync(adapter, () => {
        if (adapter === work.other && work.other.requests.length === turns)
          hide();
        return ask();
      }, signal);

    const check = await work.checkAsync(reply);

    Assert.areEqual(`${step}, ${when}: Failed This folder is private, so TeamRun doesn't offer its work to another teammate. ${turns}`,
      `${step}, ${when}: ${check.state} ${check.step} ${work.other.requests.length}`);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("before its program starts", 3)
  @TestData("right before the question", 4)
  public async stopsAtOnceWhileItLooksAtThePrivateFolders(when: string, held: number): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    const folders: PrivateFolders = Reflect.get(host.engine, "privateFolders");
    const lookAsync: (this: PrivateFolders, folder: string) => Promise<PrivateStanding> = Reflect.get(PrivateFolders.prototype, "lookAsync");
    const reached = Promise.withResolvers<void>();
    const gate = Promise.withResolvers<void>();
    let looks = 0;
    Reflect.set(folders, "lookAsync", async (folder: string) => {
      looks++;
      if (looks === held) {
        reached.resolve();
        await gate.promise;
      }
      return lookAsync.call(folders, folder);
    });
    await work.startAsync(reply);
    await reached.promise;

    await host.engine.stopWorkCheckAsync(new MessageIdParams(reply.id));
    const check = await work.checkOfAsync(reply);
    gate.resolve();
    await host.engine.shutdown();

    Assert.areEqual(`${when}: Stopped It was stopped. 0`, `${when}: ${check.state} ${check.step} ${work.other.requests.length}`);
  }

  @TestMethod
  public async sendsNoChangeAloneOnceTheFolderIsPrivateWhileItsProviderStarts(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.other.checksWith(CheckerReach.Material);
    work.other.runsIsolated();
    work.answer([]);
    const reply = await work.replyAsync();
    work.other.holdStart = () => Promise.resolve(WorkChecksTests.writeList(join(host.directory.home, "private-folders.json"), [work.folder]));

    const check = await work.checkAsync(reply);

    Assert.areEqual("Failed This folder is private, so TeamRun doesn't offer its work to another teammate. 0",
      `${check.state} ${check.step} ${work.other.requests.length}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async showsTheCheckerNothingMoreOnceTheFolderIsPrivate(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([CheckedChat.fault], []);
    const reply = await work.replyAsync();
    host.adapter.steps = [() => WorkChecksTests.writeList(join(host.directory.home, "private-folders.json"), [work.folder])];

    const check = await work.checkAsync(reply);

    Assert.areEqual("Failed This folder is private, so TeamRun doesn't offer its work to another teammate.", `${check.state} ${check.step}`);
    Assert.areEqual(1, work.other.requests.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async sendsWorkBackOnceWithWhatIsLeft(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.write({ "package.json": WorkChecksTests.manifest });
    work.answer([CheckedChat.fault], [{ number: 1, fault: "It is still lost." }]);
    const reply = await work.replyAsync();
    await work.startAsync(reply, true);
    await work.untilAsync("The build", () => host.commands.started.length === 1);
    host.commands.started[0]?.write("cart.ts: error");
    host.commands.started[0]?.end(1);
    const { at } = await work.endedAsync(reply);
    const params = new WorkCheckSendBackParams(reply.id, at, "Please finish it.");

    const sends = await Promise.allSettled([host.engine.sendWorkBackAsync(params), host.engine.sendWorkBackAsync(params)]);
    await host.engine.waitForIdle();
    const later = await Assert.throwsAsync(() => host.engine.sendWorkBackAsync(params), ServiceException);
    const messages = await work.messagesAsync();

    Assert.areEqual("fulfilled,rejected", sends.map(t => t.status).join());
    Assert.areEqual("This check isn't there any more.", later.message);
    Assert.areEqual(3, messages.length);
    Assert.areEqual(`Please finish it.\n\n${Resources.workCheckSentData}\n\nThe check left this open:\n`
      + "````\n1. It is still lost. (`src/cart.ts`, line 2)\n````\n\nThe build or the tests said:\n"
      + "````\nThe build failed.\ncart.ts: error\n````", CheckedChat.textOf(messages[2]));
    Assert.areEqual(0, (await work.listAsync()).checks.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async keepsTheCheckWhenSendingBackFails(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    await work.checkAsync(reply);
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(new MessageSendParams(work.chat.id, "Go on.", null, null, [], [], work.author.id));

    await Assert.throwsAsync(() => work.sendBackAsync(reply), ServiceException);
    await host.engine.cancelAsync(new MessageIdParams(sent.replies[0]?.id ?? ""));
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = false;
    const kept = (await work.checkOfAsync(reply)).state;
    await work.sendBackAsync(reply);
    await host.engine.waitForIdle();

    Assert.areEqual("Done", kept);
    await host.engine.shutdown();
  }

  @TestMethod
  public async waitsForTheAuthorWhoIsBusy(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([CheckedChat.fault], []);
    const reply = await work.replyAsync();
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = request => request.prompt.includes("Go on.") ? gate.promise : Promise.resolve();
    await host.engine.sendAsync(new MessageSendParams(work.chat.id, "Go on.", null, null, [], [], work.author.id));

    await work.startAsync(reply);
    await work.untilAsync("The wait for Ada", async () => (await work.checkOfAsync(reply)).step.startsWith("found 1 fault, and Ada looks at it"));
    const begun = work.waits;
    await work.untilAsync("Another try", () => work.waits > begun + 2);
    const before = (await work.messagesAsync()).length;
    gate.resolve();
    const check = await work.endedAsync(reply);

    Assert.areEqual("2 3 Done", `${before} ${(await work.messagesAsync()).length} ${check.state}`);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("the author's reply fails", "Ada didn't finish the round.")
  @TestData("the author's provider is off", "@Ada can't reply while its provider \"Ada\" is disabled. Enable the provider, or give @Ada another one.")
  @TestData("the author's provider is gone", "Ada can't answer now.")
  @TestData("the checker's turn fails", "Bob has no room left.")
  @TestData("the checker's turn is cut off", "Bob didn't finish the answer.")
  @TestData("the checker's program breaks", "Something went wrong in TeamRun, so the check ended.")
  @TestData("the checker is gone", "Bob can't answer now.")
  @TestData("the checker's provider is gone", "Bob can't answer now.")
  public async saysWhyACheckCouldntGoOn(what: string, step: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([CheckedChat.fault], []);
    const reply = await work.replyAsync();
    if (what === "the author's provider is off")
      work.other.holdTurn = async () => {
        await host.providers.setEnabledAsync(new ProviderEnabledParams(work.author.providerId, false));
      };
    if (what === "the author's provider is gone")
      work.other.holdTurn = () => {
        host.providers.findAsync = () => Promise.resolve(null);
        return Promise.resolve();
      };
    host.adapter.steps = [async () => {
      if (what === "the author's reply fails")
        throw new Error("Fixture failed");
      if (what === "the checker's turn fails")
        work.other.outcome = TurnOutcome.Failed;
      if (what === "the checker's turn is cut off")
        work.other.outcome = TurnOutcome.Interrupted;
      if (what === "the checker's turn fails")
        work.other.error = "Bob has no room left.";
      if (what === "the checker's program breaks")
        work.other.failWith = new TypeError("Fixture broke");
      if (what === "the checker is gone")
        host.teammates.findAsync = () => Promise.resolve(null);
      if (what === "the checker's provider is gone")
        host.providers.findAsync = () => Promise.resolve(null);
      await Promise.resolve();
    }];

    const check = await work.checkAsync(reply);

    Assert.areEqual(`${what}: Failed ${step}`, `${what}: ${check.state} ${check.step}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async countsTheUsageForTheCheckersProviderUnlessItsAccountChanged(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([], []);
    const reply = await work.replyAsync();
    const recorded: string[] = [];
    const record = host.planUsage.record.bind(host.planUsage);
    host.planUsage.record = (...params: Parameters<typeof record>) => {
      recorded.push(`${params[0]} ${params[1] === work.checker.providerId} ${params[2][0]?.usedPercent}`);
      return record(...params);
    };
    let account = 1;
    host.planUsage.accountOf = () => account;
    work.other.holdTurn = async () => {
      await work.other.lastListener?.onPlanUsageAsync([new PlanWindow(PlanWindowName.FiveHour, 40, null)], "2026-12-29T10:00:00.000Z");
      account = 2;
      await work.other.lastListener?.onPlanUsageAsync([new PlanWindow(PlanWindowName.FiveHour, 50, null)], "2026-12-29T10:00:01.000Z");
    };

    await work.checkAsync(reply);

    Assert.areEqual("other true 40", recorded.join());
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("the same files", "The files are the same as before this reply.")
  @TestData("only a secret file", "TeamRun can't show the text of any file that this reply changed, so there is nothing to check.")
  @TestData("no kept files", "The files from before this reply weren't kept, so TeamRun can't tell what changed.")
  public async asksNobodyWhenThereIsNothingToShow(what: string, step: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    const reply = await work.replyAsync(what === "only a secret file" ? { ".env": "TOKEN=made-up\n" } : { "src/cart.ts": "one\n" });
    if (what === "the same files")
      rmSync(join(work.folder, "src"), { recursive: true });
    if (what === "no kept files") {
      const find = host.messages.findCheckpointAsync.bind(host.messages);
      let reads = 0;
      host.messages.findCheckpointAsync = (...params: Parameters<typeof find>) => ++reads > 2 ? Promise.resolve(null) : find(...params);
    }

    const check = await work.checkAsync(reply);

    Assert.areEqual(`Failed ${step}`, `${check.state} ${check.step}`);
    Assert.areEqual(0, work.other.requests.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async namesWhatTheCheckerWasntShown(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([], []);
    const one = await work.checkAsync(await work.replyAsync({ "src/cart.ts": "one\n", ".env": "TOKEN=made-up\n" }));
    const many = await work.checkAsync(await work.replyAsync({ "src/cart.ts": "two\n", "a.pem": "a", "b.pem": "b", "c.pem": "c", "d.pem": "d" }));

    Assert.areEqual("Not shown to Bob: .env.", one.limits.join());
    Assert.areEqual("Not shown to Bob: a.pem, b.pem, c.pem and 1 more.", many.limits.join());
    Assert.isFalse(work.other.requests.some(t => t.prompt.includes("made-up")));
    await host.engine.shutdown();
  }

  @TestMethod
  public async saysWhenTheReplyMayHaveChangedMore(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Incomplete", { [Resources.partialEvidenceField]: true }, null)];

    const check = await work.checkAsync(await work.replyAsync());

    Assert.areEqual(Resources.workCheckIncomplete, check.limits.join());
    await host.engine.shutdown();
  }

  @TestMethod
  public async endsWhenTheAuthorCantBeAsked(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([CheckedChat.fault]);
    const reply = await work.replyAsync();
    work.other.holdTurn = () => host.chats.removeMemberAsync(new ChatMemberParams(work.chat.id, work.author.id));

    const check = await work.checkAsync(reply);

    Assert.areEqual("Failed true", `${check.state} ${check.step.includes("not a member of the chat")}`);
    Assert.areEqual(1, host.adapter.requests.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async leavesNoCheckRunningWhenItsStartCantBeSaved(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.write({ "package.json": WorkChecksTests.manifest });
    work.answer([]);
    const reply = await work.replyAsync();
    const start = await work.startOfAsync(reply, true);
    await WorkChecksTests.executeAsync(host, "ALTER TABLE trustedCommands RENAME TO away", []);

    await Assert.throwsAsync(() => host.engine.startWorkCheckAsync(start), Error);
    await WorkChecksTests.executeAsync(host, "ALTER TABLE away RENAME TO trustedCommands", []);
    const before = (await work.listAsync()).checks.length;
    const check = await work.checkAsync(reply);

    Assert.areEqual("0 Done", `${before} ${check.state}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async asksAboutAllFoldersThatLeftTheListAtOnce(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    const reply = await work.replyAsync();
    const file = join(host.directory.home, "private-folders.json");
    WorkChecksTests.writeList(file, [work.folder, join(work.folder, "src")]);
    await work.readAsync(reply);
    WorkChecksTests.writeList(file, []);

    const asked = await work.readAsync(reply);

    Assert.areEqual(`${Resources.privateFoldersGone} 2`, `${String(asked.refusal)} ${asked.goneFolders.length}`);
    await host.engine.shutdown();
  }

  @TestMethod
  public async saysSoWhenACheckCantBeSavedAndStillEnds(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    work.answer([], []);
    const reply = await work.replyAsync();
    await WorkChecksTests.executeAsync(host, "ALTER TABLE workChecks RENAME TO away", []);
    await Assert.throwsAsync(() => work.startAsync(reply), Error);
    await WorkChecksTests.executeAsync(host, "ALTER TABLE away RENAME TO workChecks", []);
    work.other.holdTurn = () => WorkChecksTests.executeAsync(host, "ALTER TABLE workChecks RENAME TO away", []);
    await work.startAsync(reply);
    await work.untilAsync("The log", () => ["couldn't be shown", "couldn't be saved"].every(t => host.log.lines.some(u => u.includes(t))));
    await WorkChecksTests.executeAsync(host, "ALTER TABLE away RENAME TO workChecks", []);

    Assert.areEqual("Failed", (await work.checkOfAsync(reply)).state);
    await host.engine.shutdown();
  }

  @TestMethod
  public async stopsWithItsChatAndLeavesNothingOfItBehind(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const work = await CheckedChat.createAsync(host);
    await WorkChecksTests.reachAsync(work, "the build");

    await host.chats.deleteAsync(new ChatIdParams(work.chat.id));
    await host.engine.releaseFolderAsync(work.chat.id);

    Assert.areEqual(1, host.commands.started[0]?.stops);
    const rows = await host.context.database.connection.queryAsync(new SqlQuery("SELECT messageId FROM workChecks"));
    Assert.areEqual(0, rows.length);
    await host.engine.shutdown();
  }

  private static async reachAsync(work: CheckedChat, step: string): Promise<Message> {
    const { host } = work;
    work.write({ "package.json": WorkChecksTests.manifest });
    work.answer(step === "the round" || step === "the second reading" ? [CheckedChat.fault] : [], []);
    const reply = await work.replyAsync();
    if (step === "the first reading")
      work.other.holdUntilAbort = true;
    if (step === "the round")
      host.adapter.holdUntilAbort = true;
    if (step === "the second reading")
      host.adapter.steps = [() => {
        work.other.holdUntilAbort = true;
      }];
    await work.startAsync(reply, true);
    await work.untilAsync(step, () => {
      if (step === "the first reading" || step === "the second reading")
        return work.other.requests.length === (step === "the first reading" ? 1 : 2);
      if (step === "the round")
        return host.adapter.requests.length === 2;
      if (step === "the tests" && host.commands.started.length === 1)
        host.commands.started[0]?.end(0);
      return host.commands.started.length === (step === "the build" ? 1 : 2);
    });
    return reply;
  }

  private static async executeAsync(host: CoreHost, text: string, values: readonly string[]): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery(text, values));
  }

  private static writeList(file: string, folders: readonly string[]): void {
    writeFileSync(file, JSON.stringify({ version: 1, folders }));
  }

  private static lineOf(check: WorkCheck): string {
    return [check.state, check.checker, check.writer, check.files, check.added, check.removed, check.found].join(" ");
  }
}
