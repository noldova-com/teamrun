/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AutomationEventKind, AutomationWatch, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { type AutomationCheck, AutomationOrigin } from "@noldova/teamrun.core";
import { GitHubAutomationWatcher, type IGitHubRepositoryEvent, type IGitHubRepositoryEvents, Resources } from "@noldova/teamrun.runtime";
import { ServiceException } from "@noldova/teamrun.services";

@TestClass
export class GitHubAutomationWatcherTests {
  private static readonly WRITER: IGitHubRepositoryEvent = { id: "a", number: 1, isPullRequest: false, canWrite: true, isOwn: false, isOnOwnItem: false,
    actorId: "7", isFromFork: false };
  private static readonly OWN: IGitHubRepositoryEvent = { ...GitHubAutomationWatcherTests.WRITER, id: "b", number: 2, isOwn: true, isOnOwnItem: true };
  private static readonly STRANGER: IGitHubRepositoryEvent = { ...GitHubAutomationWatcherTests.WRITER, id: "c", number: 3, canWrite: false };
  private static readonly NOBODY: IGitHubRepositoryEvent = { ...GitHubAutomationWatcherTests.WRITER, id: "f", number: 6, actorId: null };
  private static readonly FORK: IGitHubRepositoryEvent = { ...GitHubAutomationWatcherTests.OWN, id: "g", number: 7, isPullRequest: true, isOwn: false,
    isFromFork: true };
  private static readonly ON_OWN: IGitHubRepositoryEvent = { ...GitHubAutomationWatcherTests.WRITER, id: "d", number: 4, isOnOwnItem: true };
  private static readonly STRANGER_ON_OWN: IGitHubRepositoryEvent = { ...GitHubAutomationWatcherTests.STRANGER, id: "e", number: 5, isOnOwnItem: true };

  private static readonly READ: Awaited<ReturnType<IGitHubRepositoryEvents["readAsync"]>> = { rows: [], until: "place-1", restart: null, repositoryId: "11",
    accountId: "22", isSignedIn: true };

  @TestMethod
  public async startsOnlyForPeopleWhoCanWriteAndNeverForTheOwnAccountsCommentsOrChecksOfAFork(): Promise<void> {
    const starts: string[] = [];
    for (const kind of Object.values(AutomationEventKind))
      for (const isOnlyMine of [false, true])
        starts.push(`${kind} ${String(isOnlyMine)} ${(await GitHubAutomationWatcherTests.numbersAsync(kind, isOnlyMine)).join()}`);

    Assert.areEqual(["CheckFailed false 1,2,4", "CheckFailed true 2,4", "CheckPassed false 1,2,4", "CheckPassed true 2,4", "PullRequestOpened false 1,2,4,7",
      "PullRequestOpened true 2,4,7", "IssueOpened false 1,2,4,7", "IssueOpened true 2,4,7", "Commented false 1,4,7",
      "Commented true 4,7"].join("; "), starts.join("; "));
  }

  @TestMethod
  public async goesOnFromWhereTheLastReadEnded(): Promise<void> {
    const asked: unknown[] = [];
    const watcher = GitHubAutomationWatcherTests.watcherOf({
      readAsync: (host, path, kind, since) => {
        asked.push([host, path, kind, since]);
        return Promise.resolve(GitHubAutomationWatcherTests.READ);
      }
    });

    const first = await watcher.readAsync(GitHubAutomationWatcherTests.watchOf(AutomationEventKind.CheckFailed), null, new AbortController().signal);
    await watcher.readAsync(GitHubAutomationWatcherTests.watchOf(AutomationEventKind.CheckFailed), first.cursor, new AbortController().signal);

    Assert.areEqual(JSON.stringify([["github.com", "sample/trial", "ChecksFailed", null], ["github.com", "sample/trial", "ChecksFailed", "place-1"]]), JSON.stringify(asked));
    Assert.areEqual("place-1 Same 0 11 22",
      `${first.cursor} ${first.place} ${String(first.events.length)} ${first.origin.repositoryId} ${first.origin.accountId}`);
  }

  @TestMethod
  public async saysWhyGitHubIsNotReadWithoutTheModuleAnAccountTheRepositoryOrAnAnswer(): Promise<void> {
    const { READ } = GitHubAutomationWatcherTests;
    const unseen = { ...READ, until: null, repositoryId: null, accountId: null };
    const failure = new MethodFailureException(new Failure(FailureCode.Unavailable, "GitHub can't be reached."));
    const watchers = [new GitHubAutomationWatcher(() => null),
      GitHubAutomationWatcherTests.watcherOf({ readAsync: () => Promise.resolve({ ...unseen, isSignedIn: false }) }),
      GitHubAutomationWatcherTests.watcherOf({ readAsync: () => Promise.resolve(unseen) }),
      GitHubAutomationWatcherTests.watcherOf({ readAsync: () => Promise.reject(failure) })];
    const messages: string[] = [];
    for (const watcher of watchers)
      messages.push((await Assert.throwsAsync(() => watcher.readAsync(GitHubAutomationWatcherTests.watchOf(AutomationEventKind.Commented), null,
        new AbortController().signal), ServiceException)).message);

    Assert.areEqual(JSON.stringify([Resources.automationGitHubNotOn, ProtocolResources.automationGitHubSignedOut,
      Resources.formatAutomationRepositoryHidden("sample/trial"), "GitHub can't be reached."]), JSON.stringify(messages));
  }

  @TestMethod
  public async passesOnAFailureThatIsNotGitHubsAnswer(): Promise<void> {
    const failure = new Error("Broken");
    const watcher = GitHubAutomationWatcherTests.watcherOf({ readAsync: () => Promise.reject(failure) });

    const thrown = await Assert.throwsAsync(() => watcher.readAsync(GitHubAutomationWatcherTests.watchOf(AutomationEventKind.IssueOpened), null,
      new AbortController().signal), Error);

    Assert.isTrue(thrown === failure);
  }

  @TestMethod
  public async tellsAnotherRepositoryAndAnotherAccountFromALostPlace(): Promise<void> {
    const places: string[] = [];
    for (const restart of [null, "OtherRepository", "OtherAccount", "TooManyEvents", "PlaceTooLong", "UnknownPlace"])
      places.push((await GitHubAutomationWatcherTests.watcherOf({ readAsync: () => Promise.resolve({ ...GitHubAutomationWatcherTests.READ, restart }) })
        .readAsync(GitHubAutomationWatcherTests.watchOf(AutomationEventKind.IssueOpened), "1", new AbortController().signal)).place);

    Assert.areEqual("Same,OtherRepository,OtherAccount,Lost,Lost,Lost", places.join());
  }

  @TestMethod
  public async asksAboutManyPeopleInPartsAndPutsTheAnswersTogether(): Promise<void> {
    const asked: string[] = [];
    const watcher = GitHubAutomationWatcherTests.watcherOf({
      checkActorsAsync: (host, path, repositoryId, accountId, actorIds) => {
        asked.push([host, path, repositoryId, accountId, actorIds.length].join(" "));
        return Promise.resolve({ state: "Checked", writerIds: actorIds.slice(0, 1) });
      }
    });

    const actorIds = Array.from({ length: Resources.gitHubActorsAtOnce + 1 }, (_, index) => String(index + 1));
    const check = await GitHubAutomationWatcherTests.checkAsync(watcher, actorIds);

    Assert.areEqual("github.com sample/trial 11 22 40,github.com sample/trial 11 22 1", asked.join());
    Assert.areEqual("Same 1,41", `${check.place} ${check.writerIds.join()}`);
  }

  @TestMethod
  public async letsNobodyStartWhenThePlaceIsAnotherOrHidden(): Promise<void> {
    const places: string[] = [];
    for (const state of ["NotVisible", "OtherRepository", "OtherAccount"]) {
      const { place, writerIds } = await GitHubAutomationWatcherTests.checkAsync(GitHubAutomationWatcherTests.watcherOf({
        checkActorsAsync: () => Promise.resolve({ state, writerIds: ["7"] }) }), ["7"]);
      places.push(`${place} ${String(writerIds.length)}`);
    }

    Assert.areEqual("Hidden 0,OtherRepository 0,OtherAccount 0", places.join());
  }

  @TestMethod
  public async saysWhyNobodyCanBeAskedAbout(): Promise<void> {
    const failure = new MethodFailureException(new Failure(FailureCode.Unavailable, "Later."));
    const watchers = [new GitHubAutomationWatcher(() => null),
      GitHubAutomationWatcherTests.watcherOf({ checkActorsAsync: () => Promise.resolve({ state: "SignedOut", writerIds: [] }) }),
      GitHubAutomationWatcherTests.watcherOf({ checkActorsAsync: () => Promise.reject(failure) })];
    const messages: string[] = [];
    for (const watcher of watchers)
      messages.push((await Assert.throwsAsync(() => GitHubAutomationWatcherTests.checkAsync(watcher, ["7"]), ServiceException)).message);

    Assert.areEqual([Resources.automationGitHubNotOn, ProtocolResources.automationGitHubSignedOut, "Later."].join(), messages.join());
  }

  @TestMethod
  public async asksOnlyOnceTheKeptSignInsWereRead(): Promise<void> {
    const keyring = Promise.withResolvers<void>();
    const calls: string[] = [];
    const watcher = GitHubAutomationWatcherTests.watcherOf({
      waitForSignInsAsync: () => {
        calls.push("wait");
        return keyring.promise;
      },
      readAsync: () => {
        calls.push("read");
        return Promise.resolve(GitHubAutomationWatcherTests.READ);
      },
      checkActorsAsync: () => {
        calls.push("check");
        return Promise.resolve({ state: "Checked", writerIds: ["7"] });
      }
    });

    const read = watcher.readAsync(GitHubAutomationWatcherTests.watchOf(AutomationEventKind.IssueOpened), "1", new AbortController().signal);
    const check = GitHubAutomationWatcherTests.checkAsync(watcher, ["7"]);
    await new Promise<void>(resolve => setImmediate(resolve));
    const whileWaiting = calls.join();
    keyring.resolve();
    await Promise.all([read, check]);

    Assert.areEqual("wait,wait", whileWaiting);
    Assert.areEqual("wait,wait,read,check", calls.join());
  }

  @TestMethod
  public async asksNothingWhenItIsStoppedBeforeTheKeptSignInsWereRead(): Promise<void> {
    const stopping = new AbortController();
    const stopped = new Error("Stopped");
    const watcher = GitHubAutomationWatcherTests.watcherOf({
      waitForSignInsAsync: signal => new Promise<void>((_, reject) => {
        signal.addEventListener("abort", () => reject(stopped));
      })
    });

    const read = watcher.readAsync(GitHubAutomationWatcherTests.watchOf(AutomationEventKind.IssueOpened), "1", stopping.signal);
    stopping.abort();
    const thrown = await Assert.throwsAsync(() => read, Error);

    Assert.isTrue(thrown === stopped);
  }

  @TestMethod
  public knowsTheGitHubModulesServiceByItsMethods(): void {
    const readAsync = (): Promise<null> => Promise.resolve(null);
    const whole = { waitForSignInsAsync: readAsync, readAsync, checkActorsAsync: readAsync };
    const services = [whole, { ...whole, checkActorsAsync: 1 }, { ...whole, readAsync: 1 }, { ...whole, waitForSignInsAsync: 1 },
      { waitForSignInsAsync: readAsync, readAsync }, { waitForSignInsAsync: readAsync }, {}];

    Assert.areEqual("true,false,false,false,false,false,false", services.map(t => GitHubAutomationWatcher.isRepositoryEvents(t)).join());
  }

  private static async numbersAsync(kind: AutomationEventKind, isOnlyMine: boolean): Promise<readonly number[]> {
    const rows = [GitHubAutomationWatcherTests.WRITER, GitHubAutomationWatcherTests.OWN, GitHubAutomationWatcherTests.STRANGER, GitHubAutomationWatcherTests.ON_OWN,
      GitHubAutomationWatcherTests.STRANGER_ON_OWN, GitHubAutomationWatcherTests.NOBODY, GitHubAutomationWatcherTests.FORK];
    const watcher = GitHubAutomationWatcherTests.watcherOf({ readAsync: () => Promise.resolve({ ...GitHubAutomationWatcherTests.READ, rows }) });
    return (await watcher.readAsync(GitHubAutomationWatcherTests.watchOf(kind, isOnlyMine), "1", new AbortController().signal)).events.map(t => t.number);
  }

  private static watcherOf(service: Partial<IGitHubRepositoryEvents>): GitHubAutomationWatcher {
    const unexpected = (): Promise<never> => Promise.reject(new Error("Not expected"));
    return new GitHubAutomationWatcher(() => ({ waitForSignInsAsync: () => Promise.resolve(), readAsync: unexpected, checkActorsAsync: unexpected, ...service }));
  }

  private static checkAsync(watcher: GitHubAutomationWatcher, actorIds: readonly string[]): Promise<AutomationCheck> {
    return watcher.checkAsync(GitHubAutomationWatcherTests.watchOf(AutomationEventKind.IssueOpened), new AutomationOrigin("11", "22"), actorIds,
      new AbortController().signal);
  }

  private static watchOf(kind: AutomationEventKind, isOnlyMine: boolean = false): AutomationWatch {
    return new AutomationWatch(kind, "sample/trial", isOnlyMine);
  }
}
