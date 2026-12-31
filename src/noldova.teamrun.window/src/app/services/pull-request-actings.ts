/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import type { HostReference } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import type { ChatPullRequest } from "../models/chat-pull-request";
import { GitHubAccount } from "./github-account";
import { PullRequestActing } from "./pull-request-acting";
import { PullRequestTimer } from "./pull-request-timer";
import { PullRequestWatch } from "./pull-request-watch";

export class PullRequestActings {
  private static readonly kept: WeakMap<IWindowPartContext, PullRequestActings> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly timer: IPullRequestTimer = new PullRequestTimer();
  private readonly actings: Map<string, PullRequestActing> = new Map();
  private readonly release: () => void;

  private constructor(context: IWindowPartContext) {
    this.context = context;
    this.release = GitHubAccount.of(context).onSignIn(t => this.onSignIn(t));
  }

  public static of(context: IWindowPartContext): PullRequestActings {
    const known = PullRequestActings.kept.get(context);
    if (!Object.isUndefined(known))
      return known;
    const actings = new PullRequestActings(context);
    PullRequestActings.kept.set(context, actings);
    return actings;
  }

  public static release(context: IWindowPartContext): void {
    const actings = PullRequestActings.kept.get(context);
    PullRequestActings.kept.delete(context);
    if (!Object.isUndefined(actings))
      actings.release();
  }

  public actingOf(reference: HostReference): PullRequestActing {
    const key = Resources.formatActingKey(reference.host, reference.place, reference.owner, reference.repository, reference.number);
    const known = this.actings.get(key);
    if (!Object.isUndefined(known))
      return known;
    const acting = new PullRequestActing(this.context, reference, this.timer, () => PullRequestWatch.of(this.context).readAll(),
      t => PullRequestWatch.of(this.context).heed(t));
    this.actings.set(key, acting);
    return acting;
  }

  public asked(isWanted: (acting: PullRequestActing) => boolean = () => true): readonly ChatPullRequest[] {
    return [...this.actings.values()].filter(t => !Object.isNull(t.question()) && isWanted(t)).map(t => t.shown).filter(t => !Object.isNull(t));
  }

  public askedAt(url: string): ChatPullRequest | null {
    return this.asked().find(t => t.item.url === url) ?? null;
  }

  public askedIn(chatId: string): readonly ChatPullRequest[] {
    return this.asked(t => t.isShownIn(chatId));
  }

  private onSignIn(isSame: boolean): void {
    if (isSame)
      return;
    for (const acting of this.actings.values())
      acting.forget();
  }
}
