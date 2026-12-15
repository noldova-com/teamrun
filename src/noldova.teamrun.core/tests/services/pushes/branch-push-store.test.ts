/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatIdParams, CreatedPullRequest, EventName, PullRequestsMatchParams, type Teammate, TeammateIdParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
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
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.headOf(1, "one"));
    await PushRecording.matchAsync(host, "noldova-com/far", PushRecording.headOf(2, "two"));
    const before = await BranchPushStoreTests.numbersAsync(host, [bob, alice, carol]);
    await recorder.recordAsync(PushRecording.startedWith(last, first));
    const left = await PushRecording.matchAsync(host, "noldova-com/far", PushRecording.headOf(2, "two"));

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
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.headOf(1, "named"), PushRecording.headOf(2, "plain"));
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
    const details = PushRecording.ended(`git -C "${home.rootPath}" push origin lost opened both`, "a");
    const heads = [PushRecording.headOf(1, "lost"), PushRecording.headOf(2, "opened"), PushRecording.headOf(3, "both")];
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
  public async keepsATeammatesPushesAndPullRequestsWhenItsChatIsDeletedAndForgetsTheDefaultTeammatesOnes(): Promise<void> {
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
    await recorder.recordAsync(await PushRecording.askAsync(host, plain, "Push", null, PushRecording.ended("git push origin plain", "a"),
      () => clone.push("plain", new Date().toISOString())));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.headOf(1, "one"), PushRecording.headOf(2, "plain"));
    const before = (await host.chats.listPullRequestsAsync()).pullRequests.map(t => t.number).sort().join();

    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    await host.chats.deleteAsync(new ChatIdParams(plain.id));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.headOf(1, "one"), PushRecording.headOf(3, "later"),
      PushRecording.headOf(4, "plain"));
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
  public async givesAReusedBranchNamesPullRequestOnlyToTheTeammateWhoStartedItAnew(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [old, next] = [await host.createChatAsync(project), await host.createChatAsync(project)];
    const [alice, bob] = [await PushRecording.teammateAsync(host, "Alice"), await PushRecording.teammateAsync(host, "Bob")];
    const recorder = PushRecording.recorderOf(host);
    const details = PushRecording.ended("git push origin fix-ci", "a");
    const started = Date.now();
    const at = (seconds: number): string => new Date(started + seconds * 1000).toISOString();
    new PushedClone(join(project.rootPath, "app-1")).push("fix-ci", at(-1000));
    const first = PushRecording.movedTo(await PushRecording.askAsync(host, old, "@Alice push", alice, details), at(-1001), at(-999));
    const second = await PushRecording.askAsync(host, next, "@Bob push", bob, details);

    await recorder.recordAsync(first);
    await host.context.database.connection.runInTransactionAsync(t => host.context.branchPushes.matchAsync(
      new PullRequestsMatchParams("github.com", "noldova-com/app", [PushRecording.headOf(1, "fix-ci")]), at(-900), t));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.headOf(2, "fix-ci"));
    const before = (await host.context.branchPushes.listOfTeammateAsync(alice.id)).map(t => t.head.number).sort().join();
    new PushedClone(join(project.rootPath, "app-2")).push("fix-ci", at(-500));
    await recorder.recordAsync(PushRecording.movedTo(second, at(-501), at(-499)));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.headOf(2, "fix-ci"));
    const kept = (await host.chats.listPullRequestsAsync()).pullRequests;

    Assert.areEqual("1,2", before);
    Assert.areEqual("1", (await host.context.branchPushes.listOfTeammateAsync(alice.id)).map(t => t.head.number).join());
    Assert.areEqual("2", (await host.context.branchPushes.listOfTeammateAsync(bob.id)).map(t => t.head.number).join());
    Assert.areEqual("1", kept.filter(t => t.chatId === old.id).map(t => t.number).join());
    Assert.areEqual("2", kept.filter(t => t.chatId === next.id).map(t => t.number).join());
    Assert.areEqual(1, host.listener.names().filter(t => t === EventName.PullRequestReleased).length);
  }

  @TestMethod
  public async givesABranchsPullRequestToEveryTeammateWhoPushedToItSinceItsStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("app");
    const [one, two] = [await host.createChatAsync(project), await host.createChatAsync(project)];
    const [alice, bob] = [await PushRecording.teammateAsync(host, "Alice"), await PushRecording.teammateAsync(host, "Bob")];
    const clone = new PushedClone(project.rootPath);
    const recorder = PushRecording.recorderOf(host);
    const details = PushRecording.ended("git push origin shared", "a");
    const started = Date.now();
    const at = (seconds: number): string => new Date(started + seconds * 1000).toISOString();
    clone.push("shared", at(-1000));
    clone.push("shared", at(-500), "abcdef4567");
    const first = await PushRecording.askAsync(host, one, "@Alice push", alice, details);
    const second = await PushRecording.askAsync(host, two, "@Bob push", bob, details);

    await recorder.recordAsync(PushRecording.movedTo(first, at(-1001), at(-999)));
    await recorder.recordAsync(PushRecording.movedTo(second, at(-501), at(-499)));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.headOf(1, "shared"));

    Assert.areEqual("1,1", await BranchPushStoreTests.numbersAsync(host, [alice, bob]));
  }

  private static async numbersAsync(host: CoreHost, teammates: readonly Teammate[]): Promise<string> {
    const lists = await Promise.all(teammates.map(t => host.context.branchPushes.listOfTeammateAsync(t.id)));
    return lists.map(t => t.map(p => p.head.number).join("+")).join();
  }
}
