/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { MethodFailureException } from "@noldova/desktop.runtime";
import { AutomationEvent, AutomationFindings, type IAutomationWatcher } from "@noldova/teamrun.core";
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
    return "readAsync" in service && typeof service.readAsync === "function";
  }

  public async readAsync(watch: AutomationWatch, cursor: string | null, signal: AbortSignal): Promise<AutomationFindings> {
    const service = this.find();
    if (Object.isNull(service))
      throw GitHubAutomationWatcher.unread(Resources.automationGitHubNotOn);
    try {
      const { rows, until, isRestarted, isSignedIn } = await service.readAsync(Resources.gitHubHost, watch.repository, Resources.gitHubEventKinds[watch.event],
        cursor, signal);
      if (Object.isNull(until))
        throw GitHubAutomationWatcher.unread(isSignedIn ? Resources.formatAutomationRepositoryHidden(watch.repository) : ProtocolResources.automationGitHubSignedOut);
      return new AutomationFindings(rows.filter(t => GitHubAutomationWatcher.mayStart(watch, t))
        .map(t => new AutomationEvent(`${watch.event}-${t.id}`, watch.event, watch.repository, t.number, t.isPullRequest)), until, isRestarted);
    }
    catch (error) {
      throw error instanceof MethodFailureException ? GitHubAutomationWatcher.unread(error.failure.message) : error;
    }
  }

  private static mayStart(watch: AutomationWatch, event: IGitHubRepositoryEvent): boolean {
    return event.canWrite && !(watch.event === AutomationEventKind.Commented && event.isOwn) && (!watch.isOnlyMine || event.isOnOwnItem);
  }

  private static unread(message: string): ServiceException {
    return new ServiceException(ErrorCode.Unavailable, message, []);
  }
}
