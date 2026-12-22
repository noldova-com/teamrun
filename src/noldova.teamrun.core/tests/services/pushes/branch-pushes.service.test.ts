/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CreatedPullRequest, EventName, MethodName, Request, type Teammate, TeammateIdParams, TeammatePullRequestList } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakePushRemotes } from "../../fixtures/fake-push-remotes.fixture.js";
import { PushRecording } from "../../fixtures/push-recording.fixture.js";
import { PushedClone } from "../../fixtures/pushed-clone.fixture.js";

@TestClass
export class BranchPushesServiceTests {
  @TestMethod
  public async namesTheNextUnmatchedBranchesAfterTheOneLastAskedAbout(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const names = Array.from({ length: 23 }, (_, index) => `b${index + 10}`);
    await PushRecording.recorderOf(host).recordAsync(await PushRecording.askAsync(host, chat, "Push", null,
      PushRecording.ended(`git push origin ${names.join(" ")}`, "a"), () => {
        for (const name of names)
          clone.push(name, new Date().toISOString());
      }));

    const first = await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "b10"));
    const second = await PushRecording.matchAfterAsync(host, "noldova-com/app", first.unmatchedBranches.at(-1) ?? null, PushRecording.openedOf(1, "b10"));

    Assert.areEqual(names.slice(1, 21).join(), first.unmatchedBranches.join());
    Assert.areEqual([...names.slice(21), ...names.slice(1, 19)].join(), second.unmatchedBranches.join());
  }

  @TestMethod
  public async listsATeammatesPullRequestsWithItsRepositoriesAndWhatIsNotKnownAndSaysWhenThatChanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const [bob, ann] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Ann")];
    const clone = new PushedClone(join(project.rootPath, "app"));
    const broken = new PushedClone(join(project.rootPath, "broken"));
    const head = join(broken.path, ".git", "refs", "remotes", "fork", "HEAD");
    mkdirSync(join(broken.path, ".git", "logs", "refs", "remotes", "fork"), { recursive: true });
    mkdirSync(head, { recursive: true });
    const remotes = new FakePushRemotes();
    const recorder = PushRecording.recorderOf(host, remotes);
    const reply = await PushRecording.askAsync(host, chat, "@Bob push", bob, PushRecording.ended("git push origin one", "a"),
      () => clone.push("one", new Date().toISOString()));

    const none = await BranchPushesServiceTests.listAsync(host, bob);
    await recorder.recordAsync(reply);
    const pushes = BranchPushesServiceTests.changesOf(host);
    const pushed = await BranchPushesServiceTests.listAsync(host, bob);
    await recorder.recordAsync(reply);
    const again = BranchPushesServiceTests.changesOf(host);
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "one"));
    await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "one"));
    const matched = BranchPushesServiceTests.changesOf(host);
    renameSync(head, `${head}-moved`);
    await recorder.recordAsync(reply);
    const mends = BranchPushesServiceTests.changesOf(host);
    const mended = await BranchPushesServiceTests.listAsync(host, bob);

    Assert.areEqual('{"pullRequests":[],"repositories":[],"unreadFolders":[]}', JSON.stringify(none.toJson()));
    Assert.areEqual("2 2 3 4", [pushes, again, matched, mends].join(" "));
    Assert.areEqual("noldova-com/app", pushed.repositories.map(t => t.path).join());
    Assert.areEqual(broken.path, pushed.unreadFolders.join());
    Assert.areEqual(0, mended.unreadFolders.length);
    Assert.areEqual("1", mended.pullRequests.map(t => t.head.number).join());
    Assert.areEqual(0, (await BranchPushesServiceTests.listAsync(host, ann)).repositories.length);
  }

  @TestMethod
  public async saysAPushLogCouldNotBeReadWhileGitCannotNameTheRepositoryOfAnotherPush(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const bob = await PushRecording.teammateAsync(host, "Bob");
    const clone = new PushedClone(join(project.rootPath, "app"));
    const broken = new PushedClone(join(project.rootPath, "broken"));
    mkdirSync(join(broken.path, ".git", "logs", "refs", "remotes", "fork"), { recursive: true });
    mkdirSync(join(broken.path, ".git", "refs", "remotes", "fork", "HEAD"), { recursive: true });
    const remotes = new FakePushRemotes();
    remotes.isReady = false;
    remotes.unknown.add("app");
    const recorder = PushRecording.recorderOf(host, remotes);
    const reply = await PushRecording.askAsync(host, chat, "@Bob push", bob, PushRecording.ended("git push origin one", "a"),
      () => clone.push("one", new Date().toISOString()));

    const isDone = await recorder.recordAsync(reply);
    const waiting = await BranchPushesServiceTests.listAsync(host, bob);
    const changes = BranchPushesServiceTests.changesOf(host);
    remotes.isReady = true;
    remotes.unknown.clear();
    await recorder.recordAsync(reply);
    const read = await BranchPushesServiceTests.listAsync(host, bob);

    Assert.isFalse(isDone);
    Assert.areEqual(broken.path, waiting.unreadFolders.join());
    Assert.areEqual(0, waiting.repositories.length);
    Assert.areEqual(1, changes);
    Assert.areEqual("noldova-com/app", read.repositories.map(t => t.path).join());
    Assert.areEqual(2, BranchPushesServiceTests.changesOf(host));
  }

  @TestMethod
  public async listsTheRepositoryOfAPullRequestATeammateOpenedWithoutAPush(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const bob = await PushRecording.teammateAsync(host, "Bob");

    await host.chats.recordPullRequestAsync(new CreatedPullRequest(chat.id, "github.com", "noldova-com/app", 7, "one", "https://github.com/pull/7",
      "2026-12-15T08:00:00.000Z"), bob.id);

    Assert.areEqual("7", (await BranchPushesServiceTests.listAsync(host, bob)).pullRequests.map(t => t.head.number).join());
    Assert.areEqual("noldova-com/app", (await host.context.branchPushes.listRepositoriesAsync()).map(t => t.path).join());
  }

  private static async listAsync(host: CoreHost, teammate: Teammate): Promise<TeammatePullRequestList> {
    const answer = await host.dispatcher.dispatch(new Request("1", MethodName.TeammatePullRequestList, new TeammateIdParams(teammate.id).toJson()));
    return TeammatePullRequestList.fromJson(answer.payload);
  }

  private static changesOf(host: CoreHost): number {
    return host.listener.count(EventName.TeammatePullRequestsChanged);
  }
}
