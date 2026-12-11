/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { BranchPullRequest, BranchQuery, HostAccount, HostChanges, HostItem, HostPerson, HostReference, HostSignIn, ReferenceKind,
  ReferenceState } from "@noldova/git.hosting.protocol";
import { GitChanged, GitFolderParams, GitRemote, GitRepositoryScan, GitStatus, RemoteTransport, ScanEnd } from "@noldova/git.protocol";
import { ChatIdParams, ChatRewoundPayload, ChatWrittenFolders, ChatWrittenFoldersParams, CreatedPullRequest, CreatedPullRequestList, EventName, Message,
  MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";

import { TeammateSourceState } from "../../../src/app/enums/teammate-source-state";
import type { ChatPullRequestList } from "../../../src/app/models/chat-pull-request-list";
import { ChatPullRequests } from "../../../src/app/services/chat-pull-requests";
import { PolledHostEvents } from "../../../src/app/services/polled-host-events";
import { PullRequestWatch } from "../../../src/app/services/pull-request-watch";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ChatPullRequests", () => {
  const scanMethod = "git.scanRepositories";
  const statusMethod = "git.status";
  const pullRequestMethod = "git-github.readBranchPullRequest";
  const signInMethod = "git-github.readSignIn";
  const writtenMethod = "teamrun.chatWrittenFolders";
  const createdMethod = "teamrun.createdPullRequestList";
  const agent = "/work/agent";
  const app = "/work/agent/app";
  const site = "/work/agent/site";
  const signedIn = HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"])).toJson();
  let context: FakeWindowPartContext;
  let lists: ChatPullRequests;
  let watch: PullRequestWatch;
  let folders: Map<string, readonly string[]>;
  let written: Map<string, readonly string[]>;
  let created: CreatedPullRequest[];
  let branches: Map<string, string | null>;
  let pullRequests: Map<string, HostItem>;
  let signIn: JsonValue;

  const itemOf = (repository: string, number: number, state: ReferenceState, createdAt: number): HostItem =>
    new HostItem(new HostReference("git-github", "noldova-com", repository, number), ReferenceKind.PullRequest, state, `${repository} ${number}`,
      `https://github.com/noldova-com/${repository}/pull/${number}`, new HostPerson("dev", null, null), createdAt,
      state === ReferenceState.Merged || state === ReferenceState.Closed ? createdAt + 1 : null, 0,
      new HostChanges(5, 2, 3, "feature", "main", "a".repeat(40)));
  const shown = (list: ChatPullRequestList): readonly string[] => list.items.map(t => t.item.title);
  const count = (method: string): number => context.requests.filter(t => t.method === method).length;
  const replyEnded = (chatId: string, id: string): JsonValue =>
    new Message(id, chatId, 1, MessageAuthor.Provider, "m0", MessageStatus.Completed, [], SampleData.provenance, SampleData.timestamp, SampleData.timestamp,
      SampleData.timestamp, [], "t1", "Ada").toJson();

  beforeEach(() => {
    folders = new Map([["c1", [agent]], ["c2", [app]]]);
    written = new Map([["c1", [`${app}/src`, `${app}/docs`, `${site}/pages`]], ["c2", []]]);
    created = [new CreatedPullRequest("c1", "github.com", "noldova-com/lib", 3, "fix", "https://github.com/noldova-com/lib/pull/3",
      "2026-12-11T08:00:00.000Z")];
    branches = new Map([[app, "feature"], [site, null]]);
    pullRequests = new Map([["noldova-com/app:feature", itemOf("app", 7, ReferenceState.Open, 2)],
      ["noldova-com/lib:fix", itemOf("lib", 3, ReferenceState.Merged, 1)]]);
    signIn = signedIn;
    context = new FakeWindowPartContext()
      .answerModule(scanMethod, t => {
        const folder = GitFolderParams.fromJson(t).folder;
        const root = [app, site].find(u => folder === u || folder.startsWith(`${u}/`));
        return (Object.isUndefined(root) ? new GitRepositoryScan(ScanEnd.Complete, [app, site]) : new GitRepositoryScan(ScanEnd.Repository, [root])).toJson();
      })
      .answerModule(statusMethod, t => {
        const folder = GitFolderParams.fromJson(t).folder;
        return new GitStatus(branches.get(folder) ?? null, "a".repeat(40), null, [], false, `f-${folder}`, null,
          new GitRemote("origin", "github.com", `noldova-com/${folder.split("/").at(-1) ?? ""}`, RemoteTransport.Https)).toJson();
      })
      .answerModule(signInMethod, () => signIn)
      .answerModule(pullRequestMethod, t => {
        const query = BranchQuery.fromJson(t);
        return new BranchPullRequest(pullRequests.get(`${query.path}:${query.branch}`) ?? null, []).toJson();
      })
      .answerModule(writtenMethod, t => {
        const params = ChatWrittenFoldersParams.fromJson(t);
        return new ChatWrittenFolders(Object.isNull(params.messageId) ? written.get(params.chatId) ?? [] : [`${site}/next`]).toJson();
      })
      .answerModule(createdMethod, () => new CreatedPullRequestList(created).toJson());
    context.changeDependency("git", true);
    context.changeDependency("git-github", true);
    watch = new PullRequestWatch(context, new PolledHostEvents(), new ManualPullRequestTimer());
    lists = new ChatPullRequests(context, t => folders.get(t) ?? [], watch);
  });

  afterEach(() => {
    lists.stop();
    watch.stop();
  });

  it("lists the pull requests of the branches of the repositories a chat works in and of those it opened, open ones first", async () => {
    const list = lists.follow("c1");

    await Wait.until(() => expect(shown(list())).toEqual(["app 7", "lib 3"]));
    expect(list().state).toBe(TeammateSourceState.Shown);
    expect(list().repositories).toEqual([app, site]);
    expect(context.requests.filter(t => t.method === scanMethod).map(t => GitFolderParams.fromJson(t.parameters).folder))
      .toEqual([agent, `${app}/src`, `${site}/pages`]);
    expect(context.requests.filter(t => t.method === pullRequestMethod).map(t => BranchQuery.fromJson(t.parameters).branch).sort()).toEqual(["feature", "fix"]);
  });

  it("reads a branch two chats share once, and stops reading it once no chat follows it", async () => {
    const first = lists.follow("c1");
    const second = lists.follow("c2");

    await Wait.until(() => expect([shown(first()), shown(second())]).toEqual([["app 7", "lib 3"], ["app 7"]]));
    expect(context.requests.filter(t => t.method === pullRequestMethod && BranchQuery.fromJson(t.parameters).branch === "feature").length).toBe(1);
    lists.unfollow("c1");
    lists.unfollow("c2");
    lists.unfollow("c2");
    watch.readAll();
    expect(count(pullRequestMethod)).toBe(2);
  });

  it("says when the Git or GitHub module isn't installed, when GitHub is signed out, and when signing in fails, and shows them once signed in", async () => {
    signIn = HostSignIn.signedOut().toJson();
    context.emitModule("git-github.signInChanged", signIn);
    const list = lists.follow("c2");
    await Wait.until(() => expect(list().state).toBe(TeammateSourceState.SignedOut));

    signIn = signedIn;
    context.emitModule("git-github.signInChanged", signedIn);
    await Wait.until(() => expect(shown(list())).toEqual(["app 7"]));

    context.changeDependency("git-github", false);
    await Wait.until(() => expect(list().state).toBe(TeammateSourceState.ModuleMissing));
    context.answerModule(signInMethod, () => {
      throw new Error("GitHub can't be reached.");
    });
    context.changeDependency("git-github", true);
    await Wait.until(() => expect([list().state, list().failure]).toEqual([TeammateSourceState.Failed, "GitHub can't be reached."]));
  });

  it("reads one more reply's folders when it ends, the whole chat after a rewind, and adds a pull request the chat opens", async () => {
    branches.set(site, "pages");
    pullRequests.set("noldova-com/site:pages", itemOf("site", 9, ReferenceState.Draft, 3));
    written.set("c2", []);
    const list = lists.follow("c2");
    await Wait.until(() => expect(shown(list())).toEqual(["app 7"]));

    context.emit(EventName.MessageUpdated, replyEnded("c2", "r1"));
    await Wait.until(() => expect(shown(list())).toEqual(["app 7", "site 9"]));
    expect(context.requests.filter(t => t.method === writtenMethod).map(t => ChatWrittenFoldersParams.fromJson(t.parameters).messageId)).toEqual([null, "r1"]);

    context.emit(EventName.ChatRewound, new ChatRewoundPayload("c2", 0).toJson());
    await Wait.until(() => expect(shown(list())).toEqual(["app 7"]));

    const opened = new CreatedPullRequest("c2", "github.com", "noldova-com/lib", 3, "fix", "https://github.com/noldova-com/lib/pull/3",
      "2026-12-11T09:00:00.000Z");
    context.emit(EventName.PullRequestCreated, opened.toJson());
    await Wait.until(() => expect(shown(list())).toEqual(["app 7", "lib 3"]));
    context.emit(EventName.MessageUpdated, replyEnded("c9", "r2"));
    expect(count(createdMethod)).toBe(1);
  });

  it("reads a repository again when Git sees it change, and forgets a deleted chat", async () => {
    const list = lists.follow("c2");
    await Wait.until(() => expect(shown(list())).toEqual(["app 7"]));

    branches.set(app, "next");
    pullRequests.set("noldova-com/app:next", itemOf("app", 8, ReferenceState.Closed, 4));
    context.emitModule("git.changed", new GitChanged(app).toJson());
    await Wait.until(() => expect(shown(list())).toEqual(["app 8"]));
    context.emitModule("git.changed", new GitChanged("/elsewhere").toJson());

    context.emit(EventName.ChatDeleted, new ChatIdParams("c2").toJson());
    const reads = count(pullRequestMethod);
    watch.readAll();
    expect(count(pullRequestMethod)).toBe(reads);
  });

  it("reads a chat again once its own folders change, and not while they stay the same", async () => {
    written.set("c2", []);
    const list = lists.follow("c2");
    await Wait.until(() => expect(shown(list())).toEqual(["app 7"]));
    lists.checkFolders("c2");
    lists.checkFolders("c9");
    expect(count(writtenMethod)).toBe(1);

    branches.set(site, "pages");
    pullRequests.set("noldova-com/site:pages", itemOf("site", 9, ReferenceState.Draft, 3));
    folders.set("c2", [app, site]);
    lists.checkFolders("c2");
    await Wait.until(() => expect(shown(list())).toEqual(["app 7", "site 9"]));
    expect(count(writtenMethod)).toBe(2);
  });

  it("shows a failed read with its reason when no pull request could be read, and keeps the folders it had when the chat's can't be read", async () => {
    context.answerModule(pullRequestMethod, () => {
      throw new Error("offline");
    });
    context.answerModule(writtenMethod, () => {
      throw new Error("closed");
    });
    const list = lists.follow("c2");

    await Wait.until(() => expect([list().state, list().failure]).toEqual([TeammateSourceState.Failed, "offline"]));
    expect(context.lines.some(t => t.includes("closed"))).toBe(true);
  });
});
