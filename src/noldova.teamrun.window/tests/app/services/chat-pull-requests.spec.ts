/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import type { Signal } from "@angular/core";
import type { JsonValue } from "@noldova/context.json";
import { BranchPullRequest, BranchQuery, DeviceCode, HostAccount, HostItem, HostReference, HostRepositoryOrigin, HostSignIn,
  ReferenceState } from "@noldova/git.hosting.protocol";
import { GitChanged, GitFolderParams, GitRemote, GitRepositoryScan, GitStatus, RemoteTransport, ScanEnd } from "@noldova/git.protocol";
import { ChatIdParams, ChatRewoundPayload, ChatWrittenFolders, ChatWrittenFoldersParams, CreatedPullRequest, CreatedPullRequestList,
  EventName } from "@noldova/teamrun.protocol";

import { TeammateSourceState } from "../../../src/app/enums/teammate-source-state";
import type { ChatPullRequestList } from "../../../src/app/models/chat-pull-request-list";
import { ChatPullRequests } from "../../../src/app/services/chat-pull-requests";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { PullRequestWatch } from "../../../src/app/services/pull-request-watch";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
import { PullRequestBatches } from "../../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { UnhandledRejections } from "../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ChatPullRequests", () => {
  const scanMethod = "git.scanRepositories";
  const statusMethod = "git.status";
  const pullRequestMethod = "git-github.readBranchPullRequest";
  const signInMethod = "git-github.readSignIn";
  const writtenMethod = "teamrun.chatWrittenFolders";
  const createdMethod = "teamrun.createdPullRequestList";
  const originMethod = "git-github.readRepositoryOrigin";
  const agent = "/work/agent";
  const app = "/work/agent/app";
  const site = "/work/agent/site";
  const offline = "Couldn't read the pull request of noldova-com/app feature: offline";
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

  const failureOf = (list: Signal<ChatPullRequestList>): string | null => list().failures.length === 0 ? null : list().failures.map(t => t.text).join("\n");

  beforeEach(() => {
    folders = new Map([["c1", [agent]], ["c2", [app]]]);
    written = new Map([["c1", [`${app}/src`, `${app}/docs`, `${site}/pages`]], ["c2", []]]);
    created = [PullRequestSamples.created("c1", "lib", 3, "fix")];
    branches = new Map([[app, "feature"], [site, null]]);
    pullRequests = new Map([["noldova-com/app:feature", PullRequestSamples.item("app", 7, ReferenceState.Open, 2)],
      ["noldova-com/lib:fix", PullRequestSamples.item("lib", 3, ReferenceState.Merged, 1)]]);
    signIn = signedIn;
    context = PullRequestBatches.serve(new FakeWindowPartContext())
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
    watch = new PullRequestWatch(context, new ManualPullRequestTimer());
    lists = new ChatPullRequests(context, t => folders.get(t) ?? [], watch);
  });

  afterEach(() => {
    lists.stop();
    watch.stop();
  });

  it("lists the pull requests of the branches of the repositories a chat works in and of those it opened, open ones first", async () => {
    const list = lists.follow("c1");

    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7", "lib 3"]));
    expect([list().state, failureOf(list)]).toEqual([TeammateSourceState.Shown, null]);
    expect(list().repositories).toEqual([app, site]);
    expect(context.requests.filter(t => t.method === scanMethod).map(t => GitFolderParams.fromJson(t.parameters).folder))
      .toEqual([agent, `${app}/src`, `${site}/pages`]);
    expect(context.requests.filter(t => t.method === pullRequestMethod).map(t => BranchQuery.fromJson(t.parameters).branch).sort()).toEqual(["feature", "fix"]);
  });

  it("lists each pull request a chat opened from one branch of a fork, by its number", async () => {
    created = [PullRequestSamples.created("c1", "lib", 3, "dev/lib:fix"), PullRequestSamples.created("c1", "lib", 4, "dev/lib:fix")];
    context.answerModule("git-github.readReference", t => {
      const { number } = HostReference.fromJson(t);
      return PullRequestSamples.item("lib", number, number === 3 ? ReferenceState.Merged : ReferenceState.Open, number).toJson();
    });
    const list = lists.follow("c1");

    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["lib 4", "app 7", "lib 3"]));
    expect(failureOf(list)).toBeNull();
  });

  it("lists the original repository's pull request of a fork's checked-out branch, and asks once a sign-in where the fork comes from", async () => {
    context.answerModule(originMethod, () => new HostRepositoryOrigin("dev/app", "upstream/app").toJson());
    pullRequests.set("upstream/app:dev/app:feature", PullRequestSamples.item("original", 9, ReferenceState.Open, 3));
    const list = lists.follow("c2");
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["original 9", "app 7"]));
    expect(list().branches.map(t => [t.key, t.isBatched])).toEqual([["github.com/noldova-com/app:feature", true],
      ["github.com/upstream/app:dev/app:feature", false]]);

    context.emitModule("git.changed", new GitChanged(app).toJson());
    await Wait.until(() => expect(context.requestCount(statusMethod)).toBe(2));
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["original 9", "app 7"]));
    expect(context.requestCount(originMethod)).toBe(1);
    context.emitModule("git-github.signInChanged", signedIn);
    await Wait.until(() => expect(context.requestCount(originMethod)).toBe(2));
  });

  it("shows a new pull request of a fork's checked-out branch beside the merged one the chat opened from it", async () => {
    context.answerModule(originMethod, () => new HostRepositoryOrigin("dev/app", "noldova-com/lib").toJson());
    context.answerModule("git-github.readReference", () => PullRequestSamples.item("lib", 3, ReferenceState.Merged, 3).toJson());
    pullRequests.set("noldova-com/lib:dev/app:feature", PullRequestSamples.item("lib", 9, ReferenceState.Open, 4));
    created = [PullRequestSamples.created("c2", "lib", 3, "dev/app:feature")];
    const list = lists.follow("c2");

    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["lib 9", "app 7", "lib 3"]));
    pullRequests.set("noldova-com/lib:dev/app:feature", PullRequestSamples.item("lib", 3, ReferenceState.Merged, 3));
    watch.readAll();
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7", "lib 3"]));
  });

  it("names the chat's GitHub repositories only, with or without a checked-out branch", async () => {
    created = [];
    context.answerModule(statusMethod, t => new GitStatus(null, "a".repeat(40), null, [], false, "f", null,
      GitFolderParams.fromJson(t).folder === site ? null : new GitRemote("origin", "github.com", "noldova-com/app", RemoteTransport.Https)).toJson());
    const list = lists.follow("c1");

    await Wait.until(() => expect(list().isPending).toBe(false));
    expect([list().repositories, list().homes.map(t => t.path), list().branches, list().unreadHomes]).toEqual([[app, site], ["noldova-com/app"], [], []]);
  });

  it("says once when it can't read where two clones of a repository come from, reads it again on retry, and lets other faults through", async () => {
    const failures = UnhandledRejections.catch();
    try {
      context.answerModule(statusMethod, t => new GitStatus(branches.get(GitFolderParams.fromJson(t).folder) ?? "next", "a".repeat(40), null, [],
        false, "f", null, new GitRemote("origin", "github.com", "noldova-com/app", RemoteTransport.Https)).toJson());
      context.answerModule(originMethod, () => {
        throw PullRequestSamples.failure("offline");
      });
      const list = lists.follow("c1");
      const second = lists.follow("c2");
      const other = lists.follow("c3");
      await Wait.until(() => expect(failureOf(list)).toBe("Couldn't read which repository noldova-com/app was forked from: offline"));
      expect([PullRequestSamples.names(list()), context.requestCount(originMethod)]).toEqual([["app 7", "lib 3"], 1]);

      context.answerModule(originMethod, PullRequestSamples.noFork);
      list().failures[0]?.retry?.();
      await Wait.until(() => expect([failureOf(list), failureOf(second)]).toEqual([null, null]));
      expect(context.requestCount(originMethod)).toBe(2);
      expect([other().state, failureOf(other)]).toEqual([TeammateSourceState.Shown, null]);
      context.answerModule(originMethod, PullRequestSamples.fault);
      context.emitModule("git-github.signInChanged", signedIn);
      await Wait.until(() => expect(failures.reasons.map(t => t instanceof TypeError)).toEqual([true, true]));
    }
    finally {
      failures.stop();
    }
  });

  it("shows a chat's pull requests before it knows where its repository comes from, and drops an answer that comes after the chat closed", async () => {
    const origin = new DeferredResponse();
    context.answerModule(originMethod, () => origin.promise);
    const list = lists.follow("c2");
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7"]));
    expect(list().isPending).toBe(true);
    lists.unfollow("c2");

    origin.resolve(new HostRepositoryOrigin("dev/app", "upstream/app").toJson());
    await origin.promise;
    const again = lists.follow("c2");
    await Wait.until(() => expect([again().branches.length, again().isPending]).toEqual([2, false]));
    expect([list().branches, context.requestCount(originMethod)]).toEqual([[], 1]);
  });

  it("reads a branch two chats share once, and stops reading it once no chat follows it", async () => {
    const first = lists.follow("c1");
    const second = lists.follow("c2");

    await Wait.until(() => expect([PullRequestSamples.names(first()), PullRequestSamples.names(second())]).toEqual([["app 7", "lib 3"], ["app 7"]]));
    expect(context.requests.filter(t => t.method === pullRequestMethod && BranchQuery.fromJson(t.parameters).branch === "feature").length).toBe(1);
    lists.unfollow("c1");
    lists.unfollow("c2");
    lists.unfollow("c2");
    watch.readAll();
    expect(context.requestCount(pullRequestMethod)).toBe(2);
  });

  it("reads only the source that failed again: a branch, a repository's state, a folder, the folders it wrote in or the opened pull requests", async () => {
    const methods = [writtenMethod, scanMethod, statusMethod, createdMethod, pullRequestMethod];
    const counts = (): number[] => methods.map(t => context.requestCount(t));
    const failing = new Set([`${statusMethod} ${site}`, createdMethod, pullRequestMethod, `${scanMethod} ${app}`]);
    const guard = (key: string, answer: () => JsonValue): JsonValue => {
      if (failing.has(key))
        throw PullRequestSamples.failure("offline");
      return answer();
    };
    context.answerModule(statusMethod, t => {
      const { folder } = GitFolderParams.fromJson(t);
      return guard(`${statusMethod} ${folder}`, () => new GitStatus(branches.get(folder) ?? null, "a".repeat(40), null, [], false, "f", null,
        new GitRemote("origin", "github.com", "noldova-com/app", RemoteTransport.Https)).toJson());
    }).answerModule(createdMethod, () => guard(createdMethod, () => new CreatedPullRequestList(created).toJson()))
      .answerModule(pullRequestMethod, t => guard(pullRequestMethod, () => {
        const query = BranchQuery.fromJson(t);
        return new BranchPullRequest(pullRequests.get(`${query.path}:${query.branch}`) ?? null, []).toJson();
      }));
    const list = lists.follow("c1");
    const retryAsync = async (key: string, reads: readonly number[]): Promise<void> => {
      const before = counts();
      list().failures.find(t => t.key.startsWith(key))?.retry?.();
      await Wait.until(() => expect(counts().map((t, index) => t - (before[index] ?? 0))).toEqual(reads));
    };
    const keys = (): string[] => list().failures.map(t => t.key.replace(/:.*/u, ""));
    await Wait.until(() => expect(keys()).toEqual(["head", "created", "branch"]));

    failing.delete(pullRequestMethod);
    await retryAsync("branch", [0, 0, 0, 0, 1]);
    await Wait.until(() => expect([keys(), PullRequestSamples.names(list())]).toEqual([["head", "created"], ["app 7"]]));
    await retryAsync("created", [0, 0, 0, 1, 0]);
    failing.delete(`${statusMethod} ${site}`);
    await retryAsync("head", [0, 0, 1, 0, 0]);
    await Wait.until(() => expect(keys()).toEqual(["created"]));
    failing.delete(createdMethod);
    await retryAsync("created", [0, 0, 0, 1, 1]);
    await Wait.until(() => expect([keys(), PullRequestSamples.names(list())]).toEqual([[], ["app 7", "lib 3"]]));
  });

  it("reads a folder or the folders a chat wrote in again alone, and nothing for a chat nobody follows any more", async () => {
    const failing = new Set([scanMethod, writtenMethod]);
    context.answerModule(scanMethod, () => {
      if (failing.has(scanMethod))
        throw PullRequestSamples.failure("locked");
      return new GitRepositoryScan(ScanEnd.Repository, [app]).toJson();
    }).answerModule(writtenMethod, () => {
      if (failing.has(writtenMethod))
        throw PullRequestSamples.failure("closed");
      return new ChatWrittenFolders([]).toJson();
    });
    const list = lists.follow("c2");
    const counts = (): number[] => [writtenMethod, scanMethod, createdMethod].map(t => context.requestCount(t));
    const retry = (key: string): void => list().failures.find(t => t.key.startsWith(key))?.retry?.();
    await Wait.until(() => expect(list().failures.map(t => t.key)).toEqual(["written:c2", `folder:${app}`]));
    expect(counts()).toEqual([1, 1, 1]);

    retry("folder");
    await Wait.until(() => expect(counts()).toEqual([1, 2, 1]));
    await Wait.until(() => expect(list().failures.map(t => t.key)).toEqual(["written:c2", `folder:${app}`]));
    failing.delete(writtenMethod);
    retry("written");
    await Wait.until(() => expect(list().failures.map(t => t.key)).toEqual([`folder:${app}`]));
    expect(counts()).toEqual([2, 2, 1]);
    const [left] = list().failures;
    failing.delete(scanMethod);
    left?.retry?.();
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7"]));
    expect([counts(), failureOf(list)]).toEqual([[2, 3, 1], null]);

    lists.unfollow("c2");
    left?.retry?.();
    expect(counts()).toEqual([2, 3, 1]);
  });

  it("keeps reading, and doesn't say that GitHub is signed out, while the keyring is silent, and shows them once it answers", async () => {
    signIn = HostSignIn.signedOut().toJson();
    context.emitModule("git-github.signInChanged", signIn);
    const list = lists.follow("c2");
    await Wait.until(() => expect(list().state).toBe(TeammateSourceState.SignedOut));

    signIn = HostSignIn.restoring().toJson();
    context.emitModule("git-github.signInChanged", signIn);
    await Wait.until(() => expect([list().state, failureOf(list)]).toEqual([TeammateSourceState.Reading, null]));

    signIn = signedIn;
    context.emitModule("git-github.signInChanged", signedIn);

    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7"]));
  });

  it("says which module isn't installed, when GitHub is signed out, and when signing in fails, and shows them once signed in", async () => {
    signIn = HostSignIn.signedOut().toJson();
    context.emitModule("git-github.signInChanged", signIn);
    const list = lists.follow("c2");
    await Wait.until(() => expect(list().state).toBe(TeammateSourceState.SignedOut));

    signIn = signedIn;
    context.emitModule("git-github.signInChanged", signedIn);
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7"]));

    context.changeDependency("git-github", false);
    await Wait.until(() => expect([list().state, failureOf(list)]).toEqual([TeammateSourceState.ModuleMissing,
      "The GitHub module isn't installed, so pull requests don't show."]));
    context.changeDependency("git", false);
    await Wait.until(() => expect(failureOf(list)).toBe("The Git and GitHub modules aren't installed, so pull requests don't show."));
    context.changeDependency("git-github", true);
    await Wait.until(() => expect(failureOf(list)).toBe("The Git module isn't installed, so pull requests don't show."));

    context.answerModule(signInMethod, () => {
      throw PullRequestSamples.failure("GitHub can't be reached.");
    });
    context.changeDependency("git", true);
    await Wait.until(() => expect([list().state, failureOf(list)]).toEqual([TeammateSourceState.Failed, "GitHub can't be reached."]));
  });

  it("reads one more reply's folders when it ends, the whole chat after a rewind, and adds a pull request the chat opens", async () => {
    branches.set(site, "pages");
    pullRequests.set("noldova-com/site:pages", PullRequestSamples.item("site", 9, ReferenceState.Draft, 3));
    const list = lists.follow("c2");
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7"]));

    context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c2", "r1"));
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7", "site 9"]));
    expect(context.requests.filter(t => t.method === writtenMethod).map(t => ChatWrittenFoldersParams.fromJson(t.parameters).messageId)).toEqual([null, "r1"]);
    expect(context.requests.filter(t => t.method === writtenMethod).some(t => ChatWrittenFoldersParams.fromJson(t.parameters).isShown)).toBe(false);

    context.emit(EventName.ChatRewound, new ChatRewoundPayload("c2", 0).toJson());
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7"]));

    context.emit(EventName.PullRequestCreated, PullRequestSamples.created("c2", "lib", 3, "fix", "2026-12-11T09:00:00.000Z").toJson());
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7", "lib 3"]));
    context.emit(EventName.PullRequestReleased, PullRequestSamples.created("c9", "lib", 3, "fix", "2026-12-11T09:00:00.000Z").toJson());
    context.emit(EventName.PullRequestReleased, PullRequestSamples.created("c2", "lib", 3, "fix", "2026-12-11T09:00:00.000Z").toJson());
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7"]));
    context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c9", "r2"));
    expect(context.requestCount(createdMethod)).toBe(1);
  });

  it("keeps a pull request a chat opens while the list of opened pull requests is still being read", async () => {
    const answer = new DeferredResponse();
    context.answerModule(createdMethod, () => answer.promise);
    const list = lists.follow("c2");
    await Wait.until(() => expect(context.requestCount(createdMethod)).toBe(1));

    context.emit(EventName.PullRequestCreated, PullRequestSamples.created("c2", "lib", 3, "fix", "2026-12-11T09:00:00.000Z").toJson());
    answer.resolve(new CreatedPullRequestList(created).toJson());
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7", "lib 3"]));
    const listed = lists.follow("c1");
    await Wait.until(() => expect(PullRequestSamples.names(listed())).toEqual(["app 7", "lib 3"]));
  });

  it("starts from the newest list, replays only what came while it was read, and discards an older one that comes late", async () => {
    const opened = PullRequestSamples.created("c2", "lib", 3, "fix", "2026-12-11T09:00:00.000Z");
    const [older, newer] = [new DeferredResponse(), new DeferredResponse()];
    context.answerModule(createdMethod, () => older.promise);
    const list = lists.follow("c2");
    await Wait.until(() => expect(context.requestCount(createdMethod)).toBe(1));
    context.emit(EventName.PullRequestCreated, opened.toJson());
    context.answerModule(createdMethod, () => newer.promise);
    context.emit(EventName.StateResyncRequested, null);
    await Wait.until(() => expect(context.requestCount(createdMethod)).toBe(2));

    context.emit(EventName.PullRequestReleased, opened.toJson());
    newer.resolve(new CreatedPullRequestList([opened]).toJson());
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7"]));
    older.resolve(new CreatedPullRequestList([opened]).toJson());
    const other = lists.follow("c1");
    await Wait.until(() => expect(PullRequestSamples.names(other())).toEqual(["app 7"]));
    expect(PullRequestSamples.names(list())).toEqual(["app 7"]);
  });

  it("asks for the sign-in again when reading it failed and someone tries again", async () => {
    context.answerModule(signInMethod, () => {
      throw PullRequestSamples.failure("GitHub can't be reached.");
    });
    context.changeDependency("git-github", true);
    const list = lists.follow("c2");
    await Wait.until(() => expect(list().failures.map(t => t.text)).toEqual(["GitHub can't be reached."]));
    expect(list().unreadHomes).toEqual(list().failures);

    context.answerModule(signInMethod, () => signedIn);
    list().failures[0]?.retry?.();
    await Wait.until(() => expect([PullRequestSamples.names(list()), list().failures]).toEqual([["app 7"], []]));
  });

  it("drops a pull request whose release it missed once it lists them again, and keeps the newest list when an older read fails late", async () => {
    const opened = PullRequestSamples.created("c2", "lib", 3, "fix", "2026-12-11T09:00:00.000Z");
    created = [opened];
    const list = lists.follow("c2");
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7", "lib 3"]));

    const older = new DeferredResponse();
    context.answerModule(createdMethod, () => older.promise);
    context.emit(EventName.StateResyncRequested, null);
    await Wait.until(() => expect(context.requestCount(createdMethod)).toBe(2));
    context.answerModule(createdMethod, () => new CreatedPullRequestList([]).toJson());
    context.emit(EventName.StateResyncRequested, null);
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7"]));
    older.reject(PullRequestSamples.failure("closed"));
    context.emit(EventName.ChatRewound, new ChatRewoundPayload("c2", 0).toJson());

    await Wait.until(() => expect(context.requestCount(writtenMethod)).toBe(4));
    expect([context.requestCount(createdMethod), failureOf(list)]).toEqual([3, null]);
  });

  it("reads a repository again when Git sees it change, and forgets a deleted chat", async () => {
    const list = lists.follow("c2");
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7"]));

    branches.set(app, "next");
    pullRequests.set("noldova-com/app:next", PullRequestSamples.item("app", 8, ReferenceState.Closed, 4));
    context.emitModule("git.changed", new GitChanged(app).toJson());
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 8"]));
    context.emitModule("git.changed", new GitChanged("/elsewhere").toJson());

    context.emit(EventName.ChatDeleted, new ChatIdParams("c2").toJson());
    const reads = context.requestCount(pullRequestMethod);
    watch.readAll();
    expect(context.requestCount(pullRequestMethod)).toBe(reads);
  });

  it("reads a chat again once its own folders change, and not while they stay the same", async () => {
    const list = lists.follow("c2");
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7"]));
    lists.checkFolders("c2");
    lists.checkFolders("c9");
    expect(context.requestCount(writtenMethod)).toBe(1);

    branches.set(site, "pages");
    pullRequests.set("noldova-com/site:pages", PullRequestSamples.item("site", 9, ReferenceState.Draft, 3));
    folders.set("c2", [app, site]);
    lists.checkFolders("c2");
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7", "site 9"]));
    expect(context.requestCount(writtenMethod)).toBe(2);
  });

  it("shows a failed read with its reason, under the pull requests it could read, and keeps the folders it had when the chat's can't be read", async () => {
    context.answerModule(pullRequestMethod, t => {
      if (BranchQuery.fromJson(t).branch === "feature")
        throw PullRequestSamples.failure("offline");
      return new BranchPullRequest(pullRequests.get("noldova-com/lib:fix") ?? null, []).toJson();
    });
    const list = lists.follow("c2");
    await Wait.until(() => expect([list().state, failureOf(list)]).toEqual([TeammateSourceState.Failed, offline]));

    context.emit(EventName.PullRequestCreated, PullRequestSamples.created("c2", "lib", 3, "fix").toJson());
    await Wait.until(() => expect([PullRequestSamples.names(list()), failureOf(list)]).toEqual([["lib 3"], offline]));

    context.answerModule(writtenMethod, () => {
      throw PullRequestSamples.failure("closed");
    });
    context.emit(EventName.ChatRewound, new ChatRewoundPayload("c2", 0).toJson());
    await Wait.until(() => expect(failureOf(list)).toBe(["Couldn't read the folders this chat wrote in: closed", offline].join("\n")));
    expect(context.lines).toContain("Couldn't read the folders this chat wrote in: closed");
  });

  it("shows the scans, branches and opened pull requests it can't read, and reads no repository while Git is off", async () => {
    context.changeDependency("git", false);
    const off = lists.follow("c1");
    await Wait.until(() => expect(context.requestCount(pullRequestMethod)).toBe(1));
    expect([context.requestCount(scanMethod), off().state]).toEqual([0, TeammateSourceState.ModuleMissing]);
    lists.unfollow("c1");

    context.changeDependency("git", true);
    context.answerModule(scanMethod, t => {
      const folder = GitFolderParams.fromJson(t).folder;
      if (folder.startsWith(app))
        throw PullRequestSamples.failure("The index is locked.");
      return new GitRepositoryScan(folder.startsWith(site) ? ScanEnd.Repository : ScanEnd.Complete, []).toJson();
    });
    context.answerModule(statusMethod, () => Promise.reject(PullRequestSamples.failure("Git is busy.")));
    context.answerModule(createdMethod, () => {
      throw PullRequestSamples.failure("The database is locked.");
    });
    const list = lists.follow("c1");

    await Wait.until(() => expect([list().repositories, PullRequestSamples.names(list())]).toEqual([[`${site}/pages`], ["lib 3"]]));
    expect([list().state, failureOf(list)]).toEqual([TeammateSourceState.Shown, [
      `Couldn't read the Git repository of ${app}/src: The index is locked.`, `Couldn't read the Git repository of ${app}/docs: The index is locked.`,
      `Couldn't read the branch of ${site}/pages: Git is busy.`, "Couldn't read the pull requests teammates opened: The database is locked."].join("\n")]);
    expect(context.requestCount(scanMethod)).toBe(4);

    context.answerModule(createdMethod, () => new CreatedPullRequestList(created).toJson());
    context.emit(EventName.StateResyncRequested, null);
    await Wait.until(() => expect(context.requestCount(createdMethod)).toBe(3));
  });

  it("passes on each failure that isn't a read's", async () => {
    const failures = UnhandledRejections.catch();
    try {
      context.answerModule(signInMethod, PullRequestSamples.fault);
      context.emitModule("git-github.signInChanged", signedIn);
      context.answerModule(writtenMethod, PullRequestSamples.fault);
      const list = lists.follow("c2");
      await Wait.until(() => expect(failures.reasons).toHaveLength(2));

      context.answerModule(writtenMethod, () => new ChatWrittenFolders([]).toJson());
      context.answerModule(scanMethod, PullRequestSamples.fault);
      context.emit(EventName.ChatRewound, new ChatRewoundPayload("c2", 0).toJson());
      await Wait.until(() => expect(failures.reasons).toHaveLength(3));
      context.answerModule(scanMethod, () => new GitRepositoryScan(ScanEnd.Repository, [app]).toJson());
      context.answerModule(statusMethod, PullRequestSamples.fault);
      context.emit(EventName.ChatRewound, new ChatRewoundPayload("c2", 0).toJson());
      await Wait.until(() => expect(failures.reasons).toHaveLength(4));
      context.answerModule(createdMethod, PullRequestSamples.fault);
      context.emit(EventName.StateResyncRequested, null);

      await Wait.until(() => expect(failures.reasons.map(t => t instanceof TypeError)).toEqual([true, true, true, true, true]));
      expect(list().items).toEqual([]);
    }
    finally {
      failures.stop();
    }
  });

  it("ignores what doesn't concern a followed chat, keeps a pull request a chat opens twice once, and reads every chat again after a resync", async () => {
    const list = lists.follow("c2");
    lists.follow("c2");
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7"]));

    const opened = PullRequestSamples.created("c2", "lib", 3, "fix", "2026-12-11T09:00:00.000Z");
    context.emit(EventName.PullRequestCreated, opened.toJson());
    context.emit(EventName.PullRequestCreated, opened.toJson());
    context.emit(EventName.PullRequestCreated, PullRequestSamples.created("c9", "lib", 4, "next").toJson());
    await Wait.until(() => expect(PullRequestSamples.names(list())).toEqual(["app 7", "lib 3"]));
    context.emit(EventName.ChatRewound, new ChatRewoundPayload("c9", 0).toJson());
    context.emit(EventName.ChatDeleted, new ChatIdParams("c9").toJson());
    context.emitModule("git-github.signInChanged", HostSignIn.waiting(new DeviceCode("WDJB-MJHT", "https://github.com/login/device",
      Date.parse("2026-12-11T10:00:00.000Z"))).toJson());
    context.changeDependency("terminal", true);
    expect([context.requestCount(signInMethod), context.requestCount(writtenMethod)]).toEqual([1, 1]);

    context.emit(EventName.StateResyncRequested, null);
    await Wait.until(() => expect([context.requestCount(writtenMethod), context.requestCount(createdMethod)]).toEqual([2, 2]));
  });

  it("keeps the newest sign-in when an older read ends later", async () => {
    const answer = new DeferredResponse();
    context.answerModule(signInMethod, () => answer.promise);
    context.emitModule("git-github.signInChanged", signedIn);
    await Wait.until(() => expect(context.requestCount(signInMethod)).toBe(2));
    context.answerModule(signInMethod, () => HostSignIn.signedOut().toJson());
    context.emitModule("git-github.signInChanged", signedIn);
    const list = lists.follow("c2");

    await Wait.until(() => expect(list().state).toBe(TeammateSourceState.SignedOut));
    answer.resolve(signedIn);
    await answer.promise;
    expect(list().state).toBe(TeammateSourceState.SignedOut);
  });

  it("shows the pull requests it has while others are still read, and says it's reading while none is", async () => {
    const answer = new DeferredResponse();
    context.answerModule(pullRequestMethod, t => {
      const query = BranchQuery.fromJson(t);
      return query.branch === "feature" ? answer.promise : new BranchPullRequest(pullRequests.get(`${query.path}:${query.branch}`) ?? null, []).toJson();
    });
    const first = lists.follow("c1");
    const second = lists.follow("c2");

    await Wait.until(() => expect(PullRequestSamples.names(first())).toEqual(["lib 3"]));
    expect([first().state, second().state]).toEqual([TeammateSourceState.Shown, TeammateSourceState.Reading]);
    answer.resolve(new BranchPullRequest(pullRequests.get("noldova-com/app:feature") ?? null, []).toJson());
    await Wait.until(() => expect(PullRequestSamples.names(second())).toEqual(["app 7"]));
  });

  it("reads a repository's branch once for two chats reading it at once, and drops a read that ends after its chat closed", async () => {
    const answer = new DeferredResponse();
    context.answerModule(statusMethod, () => answer.promise);
    written.set("c1", [`${app}/src`]);
    folders.set("c1", []);
    const first = lists.follow("c2");
    await Wait.until(() => expect(context.requestCount(statusMethod)).toBe(1));
    const second = lists.follow("c1");
    await Wait.until(() => expect(context.requestCount(scanMethod)).toBe(2));
    lists.unfollow("c2");

    answer.resolve(new GitStatus("feature", "a".repeat(40), null, [], false, "f", null,
      new GitRemote("origin", "github.com", "noldova-com/app", RemoteTransport.Https)).toJson());
    await Wait.until(() => expect(PullRequestSamples.names(second())).toEqual(["app 7", "lib 3"]));
    expect([context.requestCount(statusMethod), first().items.length]).toEqual([1, 0]);
  });

  it("keeps one list for each window until the window releases it", () => {
    const shared = SampleData.createContext();
    ChatPullRequests.release(shared);
    const first = ChatPullRequests.of(shared);

    expect(ChatPullRequests.of(shared)).toBe(first);
    ChatPullRequests.release(shared);
    expect(ChatPullRequests.of(shared)).not.toBe(first);
    ChatPullRequests.release(shared);
    ChatStoreService.release(shared);
  });
});
