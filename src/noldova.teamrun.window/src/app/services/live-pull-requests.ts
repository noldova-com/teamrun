/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { GitHubNames } from "@noldova/git.github.protocol";
import { HostingProtocolException, type HostReference, HostReferenceList, PullRequestFollow } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import { EngineResync } from "./engine-resync";

export class LivePullRequests {
  private readonly context: IWindowPartContext;
  private readonly changed: (isNamed: (reference: HostReference) => boolean) => void;
  private readonly liveChanged: () => void;
  private readonly releases: readonly (() => void)[];
  private shown: readonly HostReference[] = [];
  private asked: string | null = LivePullRequests.keyOf([]);
  private followed: ReadonlySet<string> = new Set();
  private live: ReadonlySet<string> = new Set();
  private sending: number = 0;
  private sent: Promise<void> = Promise.resolve();

  public constructor(context: IWindowPartContext, changed: (isNamed: (reference: HostReference) => boolean) => void, liveChanged: () => void) {
    this.context = context;
    this.changed = changed;
    this.liveChanged = liveChanged;
    this.releases = [
      context.onEvent(GitHubNames.pullRequestsChangedEvent, t => this.tell(LivePullRequests.namesOf(HostReferenceList.fromJson(t).references))),
      context.onEvent(GitHubNames.livePullRequestsChangedEvent, t => this.setLive(LivePullRequests.namesOf(HostReferenceList.fromJson(t).references))),
      context.onDependencyChanged(t => this.onDependency(t)),
      EngineResync.on(context, () => this.followAgain())
    ];
  }

  public isLive(reference: HostReference): boolean {
    return this.live.has(LivePullRequests.nameOf(reference));
  }

  public show(references: readonly HostReference[]): void {
    const shown = references.slice(0, HostReferenceList.maximumReferences);
    const key = LivePullRequests.keyOf(shown);
    if (key === this.asked)
      return;
    this.asked = key;
    this.shown = shown;
    this.send();
  }

  public stop(): void {
    for (const release of this.releases)
      release();
    this.show([]);
  }

  private onDependency(moduleId: string): void {
    if (moduleId === GitHubNames.moduleId)
      this.followAgain();
  }

  private followAgain(): void {
    this.followed = new Set();
    this.setLive(new Set());
    if (this.shown.length > 0)
      this.send();
  }

  private send(): void {
    const sending = ++this.sending;
    const send = (): Promise<void> => this.sendAsync(sending);
    this.sent = this.sent.then(send, send);
  }

  private async sendAsync(sending: number): Promise<void> {
    if (sending !== this.sending || !this.context.isDependencyActive(GitHubNames.moduleId))
      return;
    const before = this.followed;
    this.followed = LivePullRequests.namesOf(this.shown);
    try {
      const live = LivePullRequests.namesOf(HostReferenceList.fromJson(await this.context.requestAsync(GitHubNames.followPullRequestsMethod,
        new PullRequestFollow(Resources.pullRequestFollower, this.shown).toJson())).references);
      this.setLive(live);
      this.tell(new Set([...live].filter(t => !before.has(t))));
    }
    catch (error) {
      if (!(error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof HostingProtocolException))
        throw error;
      this.context.log(Resources.formatPullRequestsUnfollowed(error.message));
      this.followed = new Set();
      this.setLive(new Set());
      if (sending === this.sending)
        this.asked = null;
    }
  }

  private tell(names: ReadonlySet<string>): void {
    if (names.size > 0)
      this.changed(t => names.has(LivePullRequests.nameOf(t)));
  }

  private setLive(live: ReadonlySet<string>): void {
    this.live = live;
    this.liveChanged();
  }

  private static namesOf(references: readonly HostReference[]): ReadonlySet<string> {
    return new Set(references.map(t => LivePullRequests.nameOf(t)));
  }

  private static nameOf(reference: HostReference): string {
    return reference.text.toLowerCase();
  }

  private static keyOf(references: readonly HostReference[]): string {
    return JSON.stringify(references.map(t => LivePullRequests.nameOf(t)));
  }
}
