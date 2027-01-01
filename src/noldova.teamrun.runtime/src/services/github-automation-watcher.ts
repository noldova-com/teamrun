/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { MethodFailureException } from "@noldova/desktop.runtime";
import { AutomationCheck, AutomationEvent, AutomationFindings, AutomationOrigin, AutomationPlace, type IAutomationWatcher } from "@noldova/teamrun.core";
import { AutomationEventKind, type AutomationWatch, ErrorCode, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { IGitHubRepositoryEvent } from "../interfaces/i-github-repository-event.js";
import type { IGitHubRepositoryEvents } from "../interfaces/i-github-repository-events.js";
import { Resources } from "../resources.js";

export class GitHubAutomationWatcher implements IAutomationWatcher {
  private readonly find: () => IGitHubRepositoryEvents | null;

  public constructor(find: () => IGitHubRepositoryEvents | null) {
    this.find = find;
  }

  public static isRepositoryEvents(service: object): service is IGitHubRepositoryEvents {
    return "waitForSignInsAsync" in service && typeof service.waitForSignInsAsync === "function"
      && "readAsync" in service && typeof service.readAsync === "function"
      && "checkActorsAsync" in service && typeof service.checkActorsAsync === "function";
  }

  public async readAsync(watch: AutomationWatch, cursor: string | null, signal: AbortSignal): Promise<AutomationFindings> {
    return await this.askAsync(signal, async service => {
      const { rows, until, restart, repositoryId, accountId, isSignedIn } = await service.readAsync(Resources.gitHubHost, watch.repository,
        Resources.gitHubEventKinds[watch.event], cursor, signal);
      if (Object.isNull(until) || Object.isNull(repositoryId) || Object.isNull(accountId))
        throw GitHubAutomationWatcher.unread(isSignedIn ? Resources.formatAutomationRepositoryHidden(watch.repository)
          : ProtocolResources.automationGitHubSignedOut);
      const events = rows.flatMap(t => Object.isNull(t.actorId) || !GitHubAutomationWatcher.mayStart(watch, t) ? []
        : [new AutomationEvent(`${watch.event}-${t.id}`, watch.event, watch.repository, t.number, t.isPullRequest, t.actorId)]);
      const place = Object.isNull(restart) ? AutomationPlace.Same : Resources.gitHubRestarts.get(restart) ?? AutomationPlace.Lost;
      return new AutomationFindings(events, until, place, new AutomationOrigin(repositoryId, accountId));
    });
  }

  public async checkAsync(watch: AutomationWatch, origin: AutomationOrigin, actorIds: readonly string[], signal: AbortSignal): Promise<AutomationCheck> {
    return await this.askAsync(signal, async service => {
      const writers: string[] = [];
      for (let first = 0; first < actorIds.length; first += Resources.gitHubActorsAtOnce) {
        const { state, writerIds } = await service.checkActorsAsync(Resources.gitHubHost, watch.repository, origin.repositoryId, origin.accountId,
          actorIds.slice(first, first + Resources.gitHubActorsAtOnce), signal);
        const place = Resources.gitHubCheckStates.get(state);
        if (Object.isUndefined(place))
          throw GitHubAutomationWatcher.unread(ProtocolResources.automationGitHubSignedOut);
        if (place !== AutomationPlace.Same)
          return new AutomationCheck(place, []);
        writers.push(...writerIds);
      }
      return new AutomationCheck(AutomationPlace.Same, writers);
    });
  }

  private async askAsync<T>(signal: AbortSignal, ask: (service: IGitHubRepositoryEvents) => Promise<T>): Promise<T> {
    const service = this.find();
    if (Object.isNull(service))
      throw GitHubAutomationWatcher.unread(Resources.automationGitHubNotOn);
    try {
      await service.waitForSignInsAsync(signal);
      return await ask(service);
    }
    catch (error) {
      throw error instanceof MethodFailureException ? GitHubAutomationWatcher.unread(error.failure.message) : error;
    }
  }

  private static mayStart(watch: AutomationWatch, event: IGitHubRepositoryEvent): boolean {
    const isCheck = watch.event === AutomationEventKind.CheckFailed || watch.event === AutomationEventKind.CheckPassed;
    return event.canWrite && !(isCheck && event.isFromFork) && !(watch.event === AutomationEventKind.Commented && event.isOwn)
      && (!watch.isOnlyMine || event.isOnOwnItem);
  }

  private static unread(message: string): ServiceException {
    return new ServiceException(ErrorCode.Unavailable, message, []);
  }
}
