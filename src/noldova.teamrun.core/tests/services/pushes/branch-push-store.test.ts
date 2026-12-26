/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatIdParams, CreatedPullRequest, EventName, type Teammate, TeammateIdParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { PushRecording } from "../../fixtures/push-recording.fixture.js";
import { PushedClone } from "../../fixtures/pushed-clone.fixture.js";

@TestClass
export class BranchPushStoreTests {
  @TestMethod
  public async givesAPushTwoTeammatesNameToTheChatWhoseMainFolderIsTheCloneAndToNeitherWhenThatTies(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const home = await host.openProjectAsync("app");
    const root = await host.openProjectAsync("root");
    const [mine, hers, third] = [await host.createChatAsync(home), await host.createChatAsync(root), await host.createChatAsync(root)];
    const [bob, alice, carol] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Alice"),
      await PushRecording.teammateAsync(host, "Carol")];
    const clone = new PushedClone(home.rootPath);
    const far = new PushedClone(join(root.rootPath, "far"));
    const recorder = PushRecording.recorderOf(host);
    const details = PushRecording.ended(`git -C "${home.rootPath}" push origin one; git push origin two`, "a");

    const first = await PushRecording.askAsync(host, hers, "@Alice push", alice, details, () => {
      const now = new Date().toISOString();
      clone.push("one", now);
      far.push("two", now);
    });
    const second = await PushRecording.askAsync(host, mine, "@Bob push", bob, details);
    const last = await PushRecording.askAsync(host, third, "@Carol push", carol, details);
    for (const reply of [first, second])
      await recorder.recordAsync(PushRecording.startedWith(reply, first));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "one"));
    await PushRecording.matchAsync(host, "noldova-com/far", PushRecording.openedOf(2, "two"));
    const before = await BranchPushStoreTests.numbersAsync(host, [bob, alice, carol]);
    await recorder.recordAsync(PushRecording.startedWith(last, first));
    const left = await PushRecording.matchAsync(host, "noldova-com/far", PushRecording.openedOf(2, "two"));

    Assert.areEqual("1,2,", before);
    Assert.areEqual("1,,", await BranchPushStoreTests.numbersAsync(host, [bob, alice, carol]));
    Assert.areEqual(0, left.unmatchedBranches.length);
    Assert.areEqual(mine.id, (await host.chats.listPullRequestsAsync()).pullRequests.map(t => t.chatId).join());
    Assert.areEqual(1, host.listener.names().filter(t => t === EventName.PullRequestReleased).length);
  }

  @TestMethod
  public async givesAPushTwoChatsMatchToBothOnlyWhenOneNamedTeammateWorksInThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const root = await host.openProjectAsync("app");
    const [one, two] = [await host.createChatAsync(root), await host.createChatAsync(root)];
    const bob = await PushRecording.teammateAsync(host, "Bob");
    const clone = new PushedClone(root.rootPath);
    const recorder = PushRecording.recorderOf(host);
    const named = PushRecording.ended("git push origin named", "a");
    const plain = PushRecording.ended("git push origin plain", "a");
    const pushNamed = (): void => clone.push("named", new Date().toISOString());
    const pushPlain = (): void => clone.push("plain", new Date().toISOString());

    const first = await PushRecording.askAsync(host, one, "@Bob push", bob, named, pushNamed);
    const second = await PushRecording.askAsync(host, two, "@Bob push", bob, named);
    const third = await PushRecording.askAsync(host, one, "Push", null, plain, pushPlain);
    const fourth = await PushRecording.askAsync(host, two, "Push", null, plain);
    await recorder.recordAsync(first);
    await recorder.recordAsync(PushRecording.startedWith(second, first));
    await recorder.recordAsync(third);
    await recorder.recordAsync(PushRecording.startedWith(fourth, third));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "named"), PushRecording.openedOf(2, "plain"));
    const kept = (await host.chats.listPullRequestsAsync()).pullRequests;

    Assert.areEqual("1", await BranchPushStoreTests.numbersAsync(host, [bob]));
    Assert.areEqual("1", kept.filter(t => t.chatId === one.id).map(t => t.number).join());
    Assert.areEqual("1", kept.filter(t => t.chatId === two.id).map(t => t.number).join());
  }

  @TestMethod
  public async takesAPullRequestFromTheOtherChatWhenTheClonesMainChatClaimsItsPushButNotOneItOpenedOrPushedItself(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const home = await host.openProjectAsync("app");
    const root = await host.openProjectAsync("root");
    const [mine, hers] = [await host.createChatAsync(home), await host.createChatAsync(root)];
    const [bob, alice] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Alice")];
    const clone = new PushedClone(home.rootPath);
    const other = new PushedClone(join(root.rootPath, "app-2"));
    const recorder = PushRecording.recorderOf(host);
    const details = PushRecording.ended(`git -C "${home.rootPath}" push origin lost opened both; git push origin both`, "a");
    const heads = [PushRecording.openedOf(1, "lost"), PushRecording.openedOf(2, "opened"), PushRecording.openedOf(3, "both")];
    const first = await PushRecording.askAsync(host, hers, "@Alice push", alice, details, () => {
      const now = new Date().toISOString();
      for (const name of ["lost", "opened", "both"])
        clone.push(name, now);
      other.push("both", now);
    });
    const second = await PushRecording.askAsync(host, mine, "@Bob push", bob, details);

    await recorder.recordAsync(PushRecording.startedWith(first, first));
    await PushRecording.matchAsync(host, "noldova-com/app", ...heads);
    const before = (await host.chats.listPullRequestsAsync()).pullRequests.filter(t => t.chatId === hers.id).map(t => t.number).sort().join();
    const opened = new CreatedPullRequest(hers.id, "github.com", "noldova-com/app", 2, "opened", "https://github.com/pull/2", "2026-12-15T08:00:00.000Z");
    const isNew = await host.chats.recordPullRequestAsync(opened, alice.id);
    await recorder.recordAsync(PushRecording.startedWith(second, first));
    await PushRecording.matchAsync(host, "noldova-com/app", ...heads);
    const kept = (await host.chats.listPullRequestsAsync()).pullRequests;

    Assert.areEqual("1,2,3 true", `${before} ${isNew}`);
    Assert.areEqual("2,3", kept.filter(t => t.chatId === hers.id).map(t => t.number).sort().join());
    Assert.areEqual("1,2,3", kept.filter(t => t.chatId === mine.id).map(t => t.number).sort().join());
    Assert.areEqual("2,3", (await host.context.branchPushes.listOfTeammateAsync(alice.id)).map(t => t.head.number).sort().join());
    Assert.areEqual("1,2,3", (await host.context.branchPushes.listOfTeammateAsync(bob.id)).map(t => t.head.number).sort().join());
    Assert.areEqual(1, host.listener.names().filter(t => t === EventName.PullRequestReleased).length);
  }

  @TestMethod
  public async keepsATeammatesPushesAndPullRequestsWhenItsChatIsDeletedAndForgetsThoseOfRepliesWithoutATeammate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [chat, plain] = [await host.createChatAsync(project), await host.createChatAsync(project)];
    const bob = await PushRecording.teammateAsync(host, "Bob");
    const clone = new PushedClone(join(project.rootPath, "app"));
    const recorder = PushRecording.recorderOf(host);
    await recorder.recordAsync(await PushRecording.askAsync(host, chat, "@Bob push", bob, PushRecording.ended("git push origin one later", "a"), () => {
      clone.push("one", new Date().toISOString());
      clone.push("later", new Date().toISOString());
    }));
    await recorder.recordAsync(PushRecording.withoutTeammate(await PushRecording.askAsync(host, plain, "Push", null, PushRecording.ended("git push origin plain", "a"),
      () => clone.push("plain", new Date().toISOString()))));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "one"), PushRecording.openedOf(2, "plain"));
    const before = (await host.chats.listPullRequestsAsync()).pullRequests.map(t => t.number).sort().join();

    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    await host.chats.deleteAsync(new ChatIdParams(plain.id));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "one"), PushRecording.openedOf(3, "later"),
      PushRecording.openedOf(4, "plain"));
    const kept = (await host.context.branchPushes.listOfTeammateAsync(bob.id)).map(t => t.head.number).sort().join();
    const pushes = await PushRecording.pushesAsync(host);
    await host.teammates.deleteAsync(new TeammateIdParams(bob.id));

    Assert.areEqual("1,2", before);
    Assert.areEqual("1,3", kept);
    Assert.areEqual("noldova-com/app:later,noldova-com/app:one", pushes);
    Assert.areEqual(0, (await host.chats.listPullRequestsAsync()).pullRequests.length);
    Assert.areEqual("", await PushRecording.pushesAsync(host));
    Assert.areEqual(0, (await host.context.branchPushes.listOfTeammateAsync(bob.id)).length);
  }

  @TestMethod
  public async givesAReusedBranchNamesPullRequestOnlyToTheTeammatesWhoPushedItsCommits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [old, next] = [await host.createChatAsync(project), await host.createChatAsync(project)];
    const [alice, bob] = [await PushRecording.teammateAsync(host, "Alice"), await PushRecording.teammateAsync(host, "Bob")];
    const recorder = PushRecording.recorderOf(host);
    const details = PushRecording.ended("git push origin fix-ci", "a");
    const clones = ["app-1", "app-2"].map(t => new PushedClone(join(project.rootPath, t)));
    await recorder.recordAsync(await PushRecording.askAsync(host, old, "@Alice push", alice, details,
      () => Listed.at(clones, 0).push("fix-ci", new Date().toISOString(), "aaaaaaaaaa")));

    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "fix-ci", "aaaaaaaaaa"));
    const persons = await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(2, "fix-ci", "bbbbbbbbbb"));
    const whole = await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.wholeOf(2, "fix-ci", "bbbbbbbbbb"));
    await recorder.recordAsync(await PushRecording.askAsync(host, next, "@Bob push", bob,
      PushRecording.ended("git push origin fix-ci", "a", { shellOutput: "To github.com:noldova-com/app.git\n   bbbbbbb..ccccccc  fix-ci -> fix-ci" }),
      () => Listed.at(clones, 1).push("fix-ci", new Date().toISOString(), "cccccccccc")));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(2, "fix-ci", "cccccccccc"));
    const kept = (await host.chats.listPullRequestsAsync()).pullRequests;

    Assert.areEqual("https://github.com/pull/2", persons.undecided.join());
    Assert.areEqual(0, whole.undecided.length);
    Assert.areEqual("1,2", await BranchPushStoreTests.numbersAsync(host, [alice, bob]));
    Assert.areEqual("1", kept.filter(t => t.chatId === old.id).map(t => t.number).join());
    Assert.areEqual("2", kept.filter(t => t.chatId === next.id).map(t => t.number).join());
  }

  @TestMethod
  public async givesAPullRequestToEveryTeammateWhoPushedOneOfItsCommitsOnceAllAreKnown(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("app");
    const [one, two] = [await host.createChatAsync(project), await host.createChatAsync(project)];
    const [alice, bob] = [await PushRecording.teammateAsync(host, "Alice"), await PushRecording.teammateAsync(host, "Bob")];
    const clone = new PushedClone(project.rootPath);
    const recorder = PushRecording.recorderOf(host);
    const details = PushRecording.ended("git push origin shared", "a");
    const started = Date.now();
    const at = (seconds: number): string => new Date(started + seconds * 1000).toISOString();
    clone.push("shared", at(-1000), "aaaaaaaaaa");
    clone.push("shared", at(-500), "bbbbbbbbbb");
    const first = await PushRecording.askAsync(host, one, "@Alice push", alice, details);
    const second = await PushRecording.askAsync(host, two, "@Bob push", bob, details);

    await recorder.recordAsync(PushRecording.movedTo(first, at(-1001), at(-999)));
    await recorder.recordAsync(PushRecording.movedTo(second, at(-501), at(-499)));
    const last = await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "shared", "bbbbbbbbbb"));
    const before = await BranchPushStoreTests.numbersAsync(host, [alice, bob]);
    const whole = await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.wholeOf(1, "shared", "aaaaaaaaaa", "bbbbbbbbbb"));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(2, "other", "bbbbbbbbbb"));

    Assert.areEqual(",1", before);
    Assert.areEqual("https://github.com/pull/1", last.undecided.join());
    Assert.areEqual(0, whole.undecided.length);
    Assert.areEqual("1,1", await BranchPushStoreTests.numbersAsync(host, [alice, bob]));
  }

  @TestMethod
  public async takesAPullRequestWhoseOnlyPushTurnsOutSharedAlsoWithAnOlderPushOfTheBranchThatIsNotInIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const root = await host.openProjectAsync("root");
    const [one, two] = [await host.createChatAsync(root), await host.createChatAsync(root)];
    const [alice, bob] = [await PushRecording.teammateAsync(host, "Alice"), await PushRecording.teammateAsync(host, "Bob")];
    const clone = new PushedClone(join(root.rootPath, "app"));
    const recorder = PushRecording.recorderOf(host);
    const details = PushRecording.ended("git push origin reused grown", "a");
    const started = Date.now();
    const at = (seconds: number): string => new Date(started + seconds * 1000).toISOString();
    for (const name of ["reused", "grown"]) {
      clone.push(name, at(-1000), "aaaaaaaaaa");
      clone.push(name, at(-500), "bbbbbbbbbb");
    }
    const older = await PushRecording.askAsync(host, one, "@Alice push", alice, details);
    const newer = await PushRecording.askAsync(host, one, "@Alice push again", alice, details);
    const late = await PushRecording.askAsync(host, two, "@Bob push", bob, details);

    await recorder.recordAsync(PushRecording.movedTo(older, at(-1001), at(-999)));
    await recorder.recordAsync(PushRecording.movedTo(newer, at(-501), at(-499)));
    const heads = [PushRecording.openedOf(1, "reused", "bbbbbbbbbb"), PushRecording.openedOf(2, "grown", "bbbbbbbbbb")];
    const first = await PushRecording.matchAsync(host, "noldova-com/app", ...heads);
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.wholeOf(1, "reused", "bbbbbbbbbb"),
      PushRecording.wholeOf(2, "grown", "aaaaaaaaaa", "bbbbbbbbbb"));
    const second = await PushRecording.matchAsync(host, "noldova-com/app", ...heads);
    const before = (await host.chats.listPullRequestsAsync()).pullRequests.map(t => t.number).sort().join();
    await recorder.recordAsync(PushRecording.movedTo(late, at(-501), at(-499)));

    Assert.areEqual("https://github.com/pull/1,https://github.com/pull/2", first.undecided.join());
    Assert.areEqual("https://github.com/pull/1", second.undecided.join());
    Assert.areEqual("1,2", before);
    Assert.areEqual("2", (await host.chats.listPullRequestsAsync()).pullRequests.map(t => t.number).join());
    Assert.areEqual("2,", await BranchPushStoreTests.numbersAsync(host, [alice, bob]));
    Assert.areEqual(1, host.listener.names().filter(t => t === EventName.PullRequestReleased).length);
  }

  @TestMethod
  public async leavesABranchToTheOnePushingItWhenGitRefusedTheOthersPush(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("app");
    const [one, two] = [await host.createChatAsync(project), await host.createChatAsync(project)];
    const [alice, bob] = [await PushRecording.teammateAsync(host, "Alice"), await PushRecording.teammateAsync(host, "Bob")];
    const recorder = PushRecording.recorderOf(host);
    const refused = { exitCode: 1, shellOutput: "To github.com:noldova-com/app.git\n ! [rejected]        HEAD -> feature (fetch first)" };
    const pushed = await PushRecording.askAsync(host, one, "@Alice push", alice, PushRecording.ended("git push -q origin feature", "a"),
      () => new PushedClone(project.rootPath).push("feature", new Date().toISOString()));
    const rejected = await PushRecording.askAsync(host, two, "@Bob push", bob, PushRecording.ended("git push origin HEAD:feature", "a", refused));

    await recorder.recordAsync(pushed);
    await recorder.recordAsync(PushRecording.startedWith(rejected, pushed));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "feature"));

    Assert.areEqual("1,", await BranchPushStoreTests.numbersAsync(host, [alice, bob]));
  }

  @TestMethod
  public async givesAForksPullRequestInItsOriginalRepositoryToWhoPushedItsCommitsToTheFork(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const bob = await PushRecording.teammateAsync(host, "Bob");
    const clone = new PushedClone(join(project.rootPath, "app"));
    await PushRecording.recorderOf(host).recordAsync(await PushRecording.askAsync(host, chat, "@Bob push", bob,
      PushRecording.ended("git push origin one reused late", "a"), () => {
        for (const name of ["one", "reused", "late"])
          clone.push(name, new Date().toISOString());
      }));
    const heads = [PushRecording.openedOf(1, "dev/app-today:one"), PushRecording.openedOf(2, "dev/app-today:reused", "bbbbbbbbbb")];

    await PushRecording.matchAsync(host, "upstream/app", ...heads);
    const before = await BranchPushStoreTests.numbersAsync(host, [bob]);
    const match = await PushRecording.matchForkAsync(host, "upstream/app", "noldova-com/app", ...heads);
    const given = await host.context.branchPushes.listOfTeammateAsync(bob.id);

    Assert.areEqual("", before);
    Assert.areEqual("upstream/app 1 dev/app-today:one", given.map(t => `${t.path} ${t.head.number} ${t.head.branch}`).join());
    Assert.areEqual("upstream/app 1", (await host.chats.listPullRequestsAsync()).pullRequests.map(t => `${t.path} ${t.number}`).join());
    Assert.areEqual("https://github.com/pull/2 late", `${match.undecided.join()} ${match.unmatchedBranches.join()}`);
    Assert.areEqual("noldova-com/app,upstream/app", (await host.context.branchPushes.listRepositoriesAsync()).map(t => t.path).toSorted().join());
  }

  @TestMethod
  public async takesAForksPullRequestFromTheOtherChatWhenTheClonesMainChatClaimsItsPushButNotOneAnotherOfItsPushesGives(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const home = await host.openProjectAsync("app");
    const root = await host.openProjectAsync("root");
    const [mine, hers] = [await host.createChatAsync(home), await host.createChatAsync(root)];
    const [bob, alice] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Alice")];
    const clone = new PushedClone(home.rootPath);
    const other = new PushedClone(join(root.rootPath, "other"));
    const recorder = PushRecording.recorderOf(host);
    const details = PushRecording.ended(`git -C "${home.rootPath}" push origin lost; git push origin lost`, "a");
    const first = await PushRecording.askAsync(host, hers, "@Alice push", alice, details, () => {
      const now = new Date().toISOString();
      clone.push("lost", now);
      other.push("lost", now);
    });
    const second = await PushRecording.askAsync(host, mine, "@Bob push", bob, details);
    const matchAsync = async (): Promise<void> => {
      await PushRecording.matchForkAsync(host, "upstream/app", "noldova-com/app", PushRecording.openedOf(1, "noldova-com/app:lost"));
      await PushRecording.matchForkAsync(host, "upstream/other", "noldova-com/other", PushRecording.openedOf(2, "noldova-com/other:lost"));
    };

    await recorder.recordAsync(PushRecording.startedWith(first, first));
    await matchAsync();
    const before = await BranchPushStoreTests.numbersAsync(host, [alice, bob]);
    await recorder.recordAsync(PushRecording.startedWith(second, first));
    await matchAsync();
    const kept = (await host.chats.listPullRequestsAsync()).pullRequests;

    Assert.areEqual("2+1,", before);
    Assert.areEqual("2,1", await BranchPushStoreTests.numbersAsync(host, [alice, bob]));
    Assert.areEqual("2", kept.filter(t => t.chatId === hers.id).map(t => t.number).join());
    Assert.areEqual("1", kept.filter(t => t.chatId === mine.id).map(t => t.number).join());
  }

  private static async numbersAsync(host: CoreHost, teammates: readonly Teammate[]): Promise<string> {
    const lists = await Promise.all(teammates.map(t => host.context.branchPushes.listOfTeammateAsync(t.id)));
    return lists.map(t => t.map(p => p.head.number).join("+")).join();
  }
}
