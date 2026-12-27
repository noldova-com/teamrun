/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { IssueAddress, IssueRecorder } from "@noldova/teamrun.core";
import { type Chat, EventName, MethodName, PullRequestsMatchParams, PullRequestTextParams, Request, type Teammate, TeammateIdParams,
  TeammateIssue, TeammateIssueGiveParams, TeammateIssueList } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { PushRecording } from "../../fixtures/push-recording.fixture.js";
import { PushedClone } from "../../fixtures/pushed-clone.fixture.js";

@TestClass
export class TeammateIssuesServiceTests {
  @TestMethod
  public async listsAnIssueOnceAMessageAndAPushedBranchNameIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log);
    using _subscription = host.events.subscribe(issues);
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const bob = await PushRecording.teammateAsync(host, "Bob");
    const clone = new PushedClone(join(project.rootPath, "app"));

    await TeammateIssuesServiceTests.pushAsync(host, chat, bob, clone, "@Bob take #12 and #13", "bob/12-fix", "14-other");
    await issues.whenIdleAsync();

    Assert.areEqual("Bob:noldova-com/app#12", await TeammateIssuesServiceTests.listAsync(host, bob));
    await TeammateIssuesServiceTests.succeedAsync(host, MethodName.TeammateDelete, new TeammateIdParams(bob.id).toJson());
    Assert.areEqual("", await TeammateIssuesServiceTests.listAsync(host, bob));
  }

  @TestMethod
  public async listsAnIssueThePullRequestsTextNamesAndAsksForTheTextOncePerPush(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log);
    using _subscription = host.events.subscribe(issues);
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const bob = await PushRecording.teammateAsync(host, "Bob");
    const clone = new PushedClone(join(project.rootPath, "app"));
    await TeammateIssuesServiceTests.pushAsync(host, chat, bob, clone, "@Bob take #12", "fix");
    await issues.whenIdleAsync();
    const opened = PushRecording.openedOf(3, "fix");
    const { url } = opened.head;

    const first = await PushRecording.matchAsync(host, "noldova-com/app", opened);
    const before = await TeammateIssuesServiceTests.listAsync(host, bob);
    const heard = TeammateIssuesServiceTests.changesOf(host);
    await TeammateIssuesServiceTests.succeedAsync(host, MethodName.PullRequestTextSave,
      new PullRequestTextParams("github.com", "noldova-com/app", url, PushedClone.commit, "Fix\nCloses #12, other#13").toJson());
    const second = await PushRecording.matchAsync(host, "noldova-com/app", opened);
    const pushed = await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(3, "fix", "another"), PushRecording.openedOf(4, "nobodys"));

    Assert.areEqual(url, first.unreadTexts.join());
    Assert.areEqual("", before);
    Assert.areEqual(0, second.unreadTexts.length);
    Assert.areEqual(url, pushed.unreadTexts.join());
    Assert.areEqual("Bob:noldova-com/app#12", await TeammateIssuesServiceTests.listAsync(host, bob));
    Assert.areEqual(heard + 1, TeammateIssuesServiceTests.changesOf(host));
  }

  @TestMethod
  public async asksForATextAgainAfterAWhileAndTakesWhatChangedInIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log);
    using _subscription = host.events.subscribe(issues);
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const bob = await PushRecording.teammateAsync(host, "Bob");
    await TeammateIssuesServiceTests.pushAsync(host, chat, bob, new PushedClone(join(project.rootPath, "app")), "@Bob take #12 and #13", "fix", "other");
    await issues.whenIdleAsync();
    const [first, second] = [PushRecording.openedOf(3, "fix"), PushRecording.openedOf(4, "other")];
    await PushRecording.matchAsync(host, "noldova-com/app", first, second);
    const saveAsync = async (text: string, url: string = first.head.url): Promise<string> => {
      await TeammateIssuesServiceTests.succeedAsync(host, MethodName.PullRequestTextSave,
        new PullRequestTextParams("github.com", "noldova-com/app", url, PushedClone.commit, text).toJson());
      return await TeammateIssuesServiceTests.listAsync(host, bob);
    };
    const unreadAsync = async (later: number): Promise<string> => (await host.context.database.connection.runInTransactionAsync(t =>
      host.context.issues.listUnreadTextsAsync(new PullRequestsMatchParams("github.com", "noldova-com/app", [first, second]), Date.now() + later, t))).join();

    const added = await saveAsync("Closes #12");
    const heard = TeammateIssuesServiceTests.changesOf(host);
    const same = await saveAsync("Closes #12.");
    const unheard = TeammateIssuesServiceTests.changesOf(host);
    const fresh = await unreadAsync(60_000);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE pullRequestTexts SET checkedAt = '2026-01-01T00:00:00.000Z'"));
    await saveAsync("Nothing", second.head.url);
    const aged = await unreadAsync(1_800_001);
    const replaced = await saveAsync("Closes #13");
    const removed = await saveAsync("Nothing");

    Assert.areEqual("Bob:noldova-com/app#12", added);
    Assert.areEqual(added, same);
    Assert.areEqual(heard, unheard);
    Assert.areEqual(second.head.url, fresh);
    Assert.areEqual([first.head.url, second.head.url].join(), aged);
    Assert.areEqual("Bob:noldova-com/app#13", replaced);
    Assert.areEqual("", removed);
  }

  @TestMethod
  public async listsAGivenIssueAtOnceAndOnlyAtTheTeammateItWasGivenLast(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [bob, ann] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Ann")];

    await TeammateIssuesServiceTests.giveAsync(host, "noldova-com/App#12", bob);
    const first = await TeammateIssuesServiceTests.listAsync(host, bob);
    const heard = TeammateIssuesServiceTests.changesOf(host);
    await TeammateIssuesServiceTests.giveAsync(host, "https://github.com/noldova-com/app/issues/12", ann);
    const moved = await TeammateIssuesServiceTests.listAsync(host, ann);
    await TeammateIssuesServiceTests.giveAsync(host, "noldova-com/app#12", null);

    Assert.areEqual("Bob:noldova-com/App#12", first);
    Assert.areEqual(1, heard);
    Assert.areEqual("Ann:noldova-com/app#12", moved);
    Assert.areEqual("", await TeammateIssuesServiceTests.listAsync(host, ann));
    Assert.areEqual(3, TeammateIssuesServiceTests.changesOf(host));
  }

  @TestMethod
  public async changesAnIssueOnlyWhileTheTeammateSeenWithItStillHasIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [bob, ann, cid] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Ann"),
      await PushRecording.teammateAsync(host, "Cid")];
    const changeAsync = async (teammate: Teammate | null, seen: Teammate | null): Promise<string> => {
      const response = await host.dispatcher.dispatch(new Request("r", MethodName.TeammateIssueGive,
        new TeammateIssueGiveParams("noldova-com/app#12", teammate?.id ?? null, seen?.id ?? null).toJson()));
      const owners = (await host.context.issues.listAsync()).map(t => [bob, ann, cid].filter(u => u.id === t.teammateId).map(u => u.name).join());
      return `${response.info?.name ?? "done"} ${owners.join()}`;
    };

    const first = await changeAsync(ann, null);
    const moved = await changeAsync(bob, ann);
    const heard = TeammateIssuesServiceTests.changesOf(host);
    const refused = [await changeAsync(null, ann), await changeAsync(null, null), await changeAsync(cid, ann), await changeAsync(cid, null)];
    const unheard = TeammateIssuesServiceTests.changesOf(host);
    const same = await changeAsync(bob, ann);
    const taken = await changeAsync(null, bob);
    const free = await changeAsync(cid, bob);

    Assert.areEqual("done Ann, done Bob", `${first}, ${moved}`);
    Assert.areEqual("Conflict Bob, Conflict Bob, Conflict Bob, Conflict Bob", refused.join(", "));
    Assert.areEqual(heard, unheard);
    Assert.areEqual("done Bob, done , done Cid", [same, taken, free].join(", "));
  }

  @TestMethod
  public async saysWhoGotTheIssueMeanwhile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [bob, ann] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Ann")];
    await TeammateIssuesServiceTests.giveAsync(host, "noldova-com/app#12", bob);

    const response = await host.dispatcher.dispatch(new Request("r", MethodName.TeammateIssueGive,
      new TeammateIssueGiveParams("noldova-com/app#12", null, ann.id).toJson()));

    Assert.areEqual("Bob got noldova-com/app#12 in the meantime, so TeamRun changed nothing. Do it again if you still want to.", response.info?.message);
  }

  @TestMethod
  public async keepsAnIssueWhereSomebodyPutItWhateverIsNamedOrPushedLater(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log);
    using _subscription = host.events.subscribe(issues);
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const [bob, ann] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Ann")];
    const clone = new PushedClone(join(project.rootPath, "app"));
    await TeammateIssuesServiceTests.pushAsync(host, chat, bob, clone, "@Bob take #12", "bob/12");
    await issues.whenIdleAsync();

    await TeammateIssuesServiceTests.giveAsync(host, "noldova-com/app#12", null);
    const taken = await TeammateIssuesServiceTests.listAsync(host, bob);
    await TeammateIssuesServiceTests.pushAsync(host, chat, bob, clone, "@Bob go on with #12", "bob/12-again");
    await issues.whenIdleAsync();
    await TeammateIssuesServiceTests.pushedLaterAsync(host, "bob/12-again");
    const again = await TeammateIssuesServiceTests.listAsync(host, bob);
    await TeammateIssuesServiceTests.giveAsync(host, "noldova-com/app#12", ann);
    const given = await TeammateIssuesServiceTests.listAsync(host, ann);
    await TeammateIssuesServiceTests.pushAsync(host, chat, bob, clone, "@Bob Ann has #12 now, finish your part", "bob/12-end");
    await issues.whenIdleAsync();
    await TeammateIssuesServiceTests.pushedLaterAsync(host, "bob/12-end");

    Assert.areEqual("", taken);
    Assert.areEqual("", again);
    Assert.areEqual("Ann:noldova-com/app#12", given);
    Assert.areEqual("Ann:noldova-com/app#12", await TeammateIssuesServiceTests.listAsync(host, ann));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async countsWhatIsNamedAndPushedAgainOnceAGivenIssueWasClosed(isDeleted: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log);
    using _subscription = host.events.subscribe(issues);
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const [bob, ann] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Ann")];
    await TeammateIssuesServiceTests.giveAsync(host, "noldova-com/app#12", ann);
    await TeammateIssuesServiceTests.succeedAsync(host, MethodName.IssuesSettle, new TeammateIssueList(await host.context.issues.listAsync()).toJson());
    const closed = await TeammateIssuesServiceTests.listAsync(host, ann);
    if (isDeleted)
      await TeammateIssuesServiceTests.succeedAsync(host, MethodName.TeammateDelete, new TeammateIdParams(ann.id).toJson());

    await TeammateIssuesServiceTests.pushAsync(host, chat, bob, new PushedClone(join(project.rootPath, "app")), "@Bob #12 is open again", "bob/12");
    await issues.whenIdleAsync();
    await TeammateIssuesServiceTests.pushedLaterAsync(host, "bob/12");

    Assert.areEqual("", closed);
    Assert.areEqual("Bob:noldova-com/app#12", await TeammateIssuesServiceTests.listAsync(host, bob));
  }

  @TestMethod
  public async leavesTheIssueOfADeletedTeammateToNobody(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log);
    using _subscription = host.events.subscribe(issues);
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const [bob, ann] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Ann")];
    await TeammateIssuesServiceTests.pushAsync(host, chat, bob, new PushedClone(join(project.rootPath, "app")), "@Bob take #12", "bob/12");
    await issues.whenIdleAsync();
    const before = await TeammateIssuesServiceTests.listAsync(host, bob);
    await TeammateIssuesServiceTests.giveAsync(host, "noldova-com/app#12", ann);

    await TeammateIssuesServiceTests.succeedAsync(host, MethodName.TeammateDelete, new TeammateIdParams(ann.id).toJson());

    Assert.areEqual("Bob:noldova-com/app#12", before);
    Assert.areEqual("", await TeammateIssuesServiceTests.listAsync(host, bob));
  }

  @TestMethod
  public async showsASettledIssueAgainOnceItIsGiven(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const bob = await PushRecording.teammateAsync(host, "Bob");
    await host.context.issues.giveAsync(new IssueAddress("github.com", "noldova-com/app", 12), bob.id, "2026-01-01T00:00:00.000Z");
    await TeammateIssuesServiceTests.succeedAsync(host, MethodName.IssuesSettle, new TeammateIssueList(await host.context.issues.listAsync()).toJson());
    const settled = await TeammateIssuesServiceTests.listAsync(host, bob);

    await TeammateIssuesServiceTests.giveAsync(host, "noldova-com/app#12", bob);

    Assert.areEqual("", settled);
    Assert.areEqual("Bob:noldova-com/app#12", await TeammateIssuesServiceTests.listAsync(host, bob));
  }

  @TestMethod
  public async refusesATextThatNamesNoIssueATeammateThatIsNotThereAndAnIssueNobodyHas(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const refusalAsync = async (issue: string, teammateId: string | null): Promise<string> => {
      const response = await host.dispatcher.dispatch(new Request("r", MethodName.TeammateIssueGive, new TeammateIssueGiveParams(issue, teammateId).toJson()));
      return `${response.info?.name} ${response.info?.message}`;
    };

    Assert.areEqual("InvalidParams Name the issue by its address, or as owner/repository#12 when it is on GitHub.", await refusalAsync("#12", "bob"));
    Assert.areEqual("NotFound Teammate not found: bob.", await refusalAsync("noldova-com/app#12", "bob"));
    Assert.areEqual("NotFound No teammate has noldova-com/app#12.", await refusalAsync("noldova-com/app#12", null));
    Assert.areEqual(0, TeammateIssuesServiceTests.changesOf(host));
  }

  @TestMethod
  public async leavesASettledIssueOutUntilSomethingNamesItAfterTheHostWasAsked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log);
    using _subscription = host.events.subscribe(issues);
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const bob = await PushRecording.teammateAsync(host, "Bob");
    const clone = new PushedClone(join(project.rootPath, "app"));
    await TeammateIssuesServiceTests.pushAsync(host, chat, bob, clone, "@Bob take #12 and #13", "12-13");
    await issues.whenIdleAsync();

    const asked = (await host.context.issues.listAsync()).filter(t => t.number === 12);
    const early = asked.map(t => new TeammateIssue(t.teammateId, t.host, t.path, t.number, t.namedAt, "2026-01-01T00:00:00.000Z"));
    await TeammateIssuesServiceTests.succeedAsync(host, MethodName.IssuesSettle, new TeammateIssueList(early).toJson());
    const named = await TeammateIssuesServiceTests.listAsync(host, bob);
    await TeammateIssuesServiceTests.succeedAsync(host, MethodName.IssuesSettle, new TeammateIssueList(asked).toJson());
    await TeammateIssuesServiceTests.succeedAsync(host, MethodName.IssuesSettle, new TeammateIssueList(early).toJson());
    const settled = await TeammateIssuesServiceTests.listAsync(host, bob);

    Assert.areEqual("Bob:noldova-com/app#13 Bob:noldova-com/app#12", named);
    Assert.areEqual("Bob:noldova-com/app#13", settled);
  }

  @TestMethod
  public async keepsTheTextAndTheSettledIssueOfADeletedTeammateWhileAnotherNeedsThemAndTakesNoneAfterwards(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log);
    using _subscription = host.events.subscribe(issues);
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const [bob, cid] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Cid")];
    const clone = new PushedClone(join(project.rootPath, "app"));
    const started = Date.now();
    const at = (seconds: number): string => new Date(started + seconds * 1000).toISOString();
    clone.push("bob-13", at(-1000), "aaaaaaaaaa");
    clone.push("shared", at(-1000), "aaaaaaaaaa");
    clone.push("shared", at(-500), "bbbbbbbbbb");
    const first = await PushRecording.askAsync(host, chat, "@Bob take #12 and #13", bob, PushRecording.ended("git push origin bob-13 shared", "a"));
    const second = await PushRecording.askAsync(host, chat, "@Cid take #12", cid, PushRecording.ended("git push origin shared", "a"));
    await PushRecording.recorderOf(host).recordAsync(PushRecording.movedTo(first, at(-1001), at(-999)));
    await PushRecording.recorderOf(host).recordAsync(PushRecording.movedTo(second, at(-501), at(-499)));
    await issues.whenIdleAsync();
    const [own, shared] = [PushRecording.openedOf(3, "bob-13", "aaaaaaaaaa"), PushRecording.wholeOf(4, "shared", "aaaaaaaaaa", "bbbbbbbbbb")];
    await PushRecording.matchAsync(host, "noldova-com/app", own, shared);
    const owners = await TeammateIssuesServiceTests.ownersAsync(host);
    const asked = new TeammateIssueList([12, 13].map(t => new TeammateIssue(bob.id, "github.com", "noldova-com/app", t, "2026-01-01T00:00:00.000Z",
      "2026-01-01T00:00:00.000Z")));
    const answerAsync = async (): Promise<string> => {
      for (const { head } of [own, shared])
        await TeammateIssuesServiceTests.succeedAsync(host, MethodName.PullRequestTextSave,
          new PullRequestTextParams("github.com", "noldova-com/app", head.url, PushedClone.commit, "Closes #12").toJson());
      await TeammateIssuesServiceTests.succeedAsync(host, MethodName.IssuesSettle, asked.toJson());
      return await TeammateIssuesServiceTests.keptAsync(host);
    };

    const both = await answerAsync();
    await TeammateIssuesServiceTests.succeedAsync(host, MethodName.TeammateDelete, new TeammateIdParams(bob.id).toJson());
    const one = await TeammateIssuesServiceTests.keptAsync(host);
    const heard = TeammateIssuesServiceTests.changesOf(host);
    const late = await answerAsync();
    const unheard = TeammateIssuesServiceTests.changesOf(host);
    await TeammateIssuesServiceTests.succeedAsync(host, MethodName.TeammateDelete, new TeammateIdParams(cid.id).toJson());
    const none = await TeammateIssuesServiceTests.keptAsync(host);
    const last = await answerAsync();

    const [twelve, thirteen] = [12, 13].map(t => `["github.com","noldova-com/app",${t}]`);
    Assert.areEqual("bob 3, bob 4, cid 4", owners);
    Assert.areEqual([own.head.url, shared.head.url, twelve, thirteen].join(" "), both);
    Assert.areEqual([shared.head.url, twelve].join(" "), one);
    Assert.areEqual(one, late);
    Assert.areEqual(heard, unheard);
    Assert.areEqual(" ", `${none} ${last}`);
  }

  private static async ownersAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT t.name || ' ' || json_extract(p.json, '$.number') AS owner "
      + "FROM teammatePullRequests p JOIN teammates t ON t.id = p.teammateId ORDER BY owner"))).map(t => t.readString("owner")).join(", ");
  }

  private static async keptAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT name FROM (SELECT 1 AS part, url AS name FROM pullRequestTexts "
      + "UNION ALL SELECT 2, issue FROM settledIssues) ORDER BY part, name"))).map(t => t.readString("name")).join(" ");
  }

  private static async pushAsync(host: CoreHost, chat: Chat, teammate: Teammate, clone: PushedClone, text: string, ...branches: readonly string[]): Promise<void> {
    await PushRecording.recorderOf(host).recordAsync(await PushRecording.askAsync(host, chat, text, teammate,
      PushRecording.ended(`git push origin ${branches.join(" ")}`, "a"), () => {
        for (const branch of branches)
          clone.push(branch, new Date().toISOString());
      }));
  }

  private static async pushedLaterAsync(host: CoreHost, branch: string): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE branchPushes SET pushedAt = ? WHERE branch = ?", [new Date().toISOString(), branch]));
  }

  private static async giveAsync(host: CoreHost, issue: string, teammate: Teammate | null): Promise<void> {
    await TeammateIssuesServiceTests.succeedAsync(host, MethodName.TeammateIssueGive, new TeammateIssueGiveParams(issue, teammate?.id ?? null).toJson());
  }

  private static async listAsync(host: CoreHost, teammate: Teammate): Promise<string> {
    return TeammateIssueList.fromJson(await TeammateIssuesServiceTests.succeedAsync(host, MethodName.TeammateIssueList, null)).issues
      .map(t => `${t.teammateId === teammate.id ? teammate.name : t.teammateId}:${t.path}#${t.number}`).join(" ");
  }

  private static async succeedAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors, JSON.stringify(response.toJson()));
    return response.payload;
  }

  private static changesOf(host: CoreHost): number {
    return host.listener.count(EventName.TeammateIssuesChanged);
  }
}
