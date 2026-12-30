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
import { GitHubAutomationWatcher, type IGitHubRepositoryEvent, type IGitHubRepositoryEvents, Resources } from "@noldova/teamrun.runtime";
import { ServiceException } from "@noldova/teamrun.services";

@TestClass
export class GitHubAutomationWatcherTests {
  private static readonly WRITER: IGitHubRepositoryEvent = { id: "a", number: 1, isPullRequest: false, canWrite: true, isOwn: false, isOnOwnItem: false };
  private static readonly OWN: IGitHubRepositoryEvent = { ...GitHubAutomationWatcherTests.WRITER, id: "b", number: 2, isOwn: true, isOnOwnItem: true };
  private static readonly STRANGER: IGitHubRepositoryEvent = { ...GitHubAutomationWatcherTests.WRITER, id: "c", number: 3, canWrite: false };
  private static readonly ON_OWN: IGitHubRepositoryEvent = { ...GitHubAutomationWatcherTests.WRITER, id: "d", number: 4, isOnOwnItem: true };
  private static readonly STRANGER_ON_OWN: IGitHubRepositoryEvent = { ...GitHubAutomationWatcherTests.STRANGER, id: "e", number: 5, isOnOwnItem: true };

  @TestMethod
  public async startsOnlyForPeopleWhoCanWriteAndNeverForTheOwnAccountsComments(): Promise<void> {
    const starts: string[] = [];
    for (const kind of Object.values(AutomationEventKind))
      for (const isOnlyMine of [false, true])
        starts.push(`${kind} ${String(isOnlyMine)} ${(await GitHubAutomationWatcherTests.numbersAsync(kind, isOnlyMine)).join()}`);

    Assert.areEqual(["CheckFailed false 1,2,4", "CheckFailed true 2,4", "CheckPassed false 1,2,4", "CheckPassed true 2,4", "PullRequestOpened false 1,2,4",
      "PullRequestOpened true 2,4", "IssueOpened false 1,2,4", "IssueOpened true 2,4", "Commented false 1,4", "Commented true 4"].join("; "), starts.join("; "));
  }

  @TestMethod
  public async goesOnFromWhereTheLastReadEnded(): Promise<void> {
    const asked: unknown[] = [];
    const watcher = new GitHubAutomationWatcher(() => ({
      readAsync: (host, path, kind, since) => {
        asked.push([host, path, kind, since]);
        return Promise.resolve({ rows: [], until: "place-1", isRestarted: true, isSignedIn: true });
      }
    }));

    const first = await watcher.readAsync(GitHubAutomationWatcherTests.watchOf(AutomationEventKind.CheckFailed), null, new AbortController().signal);
    await watcher.readAsync(GitHubAutomationWatcherTests.watchOf(AutomationEventKind.CheckFailed), first.cursor, new AbortController().signal);

    Assert.areEqual(JSON.stringify([["github.com", "sample/trial", "ChecksFailed", null], ["github.com", "sample/trial", "ChecksFailed", "place-1"]]), JSON.stringify(asked));
    Assert.areEqual("place-1 true 0", `${first.cursor} ${String(first.isRestarted)} ${String(first.events.length)}`);
  }

  @TestMethod
  public async saysWhyGitHubIsNotReadWithoutTheModuleAnAccountTheRepositoryOrAnAnswer(): Promise<void> {
    const services: readonly (IGitHubRepositoryEvents | null)[] = [null,
      { readAsync: () => Promise.resolve({ rows: [], until: null, isRestarted: false, isSignedIn: false }) },
      { readAsync: () => Promise.resolve({ rows: [], until: null, isRestarted: false, isSignedIn: true }) },
      { readAsync: () => Promise.reject(new MethodFailureException(new Failure(FailureCode.Unavailable, "GitHub can't be reached."))) }];
    const messages: string[] = [];
    for (const service of services)
      messages.push((await Assert.throwsAsync(() => new GitHubAutomationWatcher(() => service)
        .readAsync(GitHubAutomationWatcherTests.watchOf(AutomationEventKind.Commented), null, new AbortController().signal), ServiceException)).message);

    Assert.areEqual(JSON.stringify([Resources.automationGitHubNotOn, ProtocolResources.automationGitHubSignedOut,
      Resources.formatAutomationRepositoryHidden("sample/trial"), "GitHub can't be reached."]), JSON.stringify(messages));
  }

  @TestMethod
  public async passesOnAFailureThatIsNotGitHubsAnswer(): Promise<void> {
    const failure = new Error("Broken");
    const watcher = new GitHubAutomationWatcher(() => ({ readAsync: () => Promise.reject(failure) }));

    const thrown = await Assert.throwsAsync(() => watcher.readAsync(GitHubAutomationWatcherTests.watchOf(AutomationEventKind.IssueOpened), null,
      new AbortController().signal), Error);

    Assert.isTrue(thrown === failure);
  }

  @TestMethod
  public knowsTheGitHubModulesServiceByItsMethod(): void {
    const services = [{ readAsync: () => Promise.resolve(null) }, { readAsync: 1 }, {}];

    Assert.areEqual("true,false,false", services.map(t => GitHubAutomationWatcher.isRepositoryEvents(t)).join());
  }

  private static async numbersAsync(kind: AutomationEventKind, isOnlyMine: boolean): Promise<readonly number[]> {
    const rows = [GitHubAutomationWatcherTests.WRITER, GitHubAutomationWatcherTests.OWN, GitHubAutomationWatcherTests.STRANGER, GitHubAutomationWatcherTests.ON_OWN,
      GitHubAutomationWatcherTests.STRANGER_ON_OWN];
    const watcher = new GitHubAutomationWatcher(() => ({ readAsync: () => Promise.resolve({ rows, until: "place-1", isRestarted: false, isSignedIn: true }) }));
    return (await watcher.readAsync(GitHubAutomationWatcherTests.watchOf(kind, isOnlyMine), "1", new AbortController().signal)).events.map(t => t.number);
  }

  private static watchOf(kind: AutomationEventKind, isOnlyMine: boolean = false): AutomationWatch {
    return new AutomationWatch(kind, "sample/trial", isOnlyMine);
  }
}
