/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MergeMethod } from "@noldova/git.hosting.protocol";

import type { IIdentified } from "../interfaces/i-identified";
import type { PullRequestActing } from "../services/pull-request-acting";
import type { ChatPullRequest } from "./chat-pull-request";
import { PullRequestOffer } from "./pull-request-offer";

export class PullRequestNeed implements IIdentified {
  public readonly teammateId: string;
  public readonly item: ChatPullRequest;
  public readonly methods: readonly MergeMethod[];

  private constructor(teammateId: string, item: ChatPullRequest, methods: readonly MergeMethod[]) {
    this.teammateId = teammateId;
    this.item = item;
    this.methods = methods;
  }

  public static of(teammateId: string, item: ChatPullRequest, acting: PullRequestActing, isWorkedOn: boolean): PullRequestNeed | null {
    const methods = PullRequestNeed.methodsOf(item, acting);
    const isNeeded = methods.length > 0 || item.isFailing && !isWorkedOn || !Object.isNull(acting.question());
    return isNeeded ? new PullRequestNeed(teammateId, item, methods) : null;
  }

  public get id(): string {
    return this.item.item.url;
  }

  public get isReady(): boolean {
    return this.methods.length > 0;
  }

  private static methodsOf(item: ChatPullRequest, acting: PullRequestActing): readonly MergeMethod[] {
    const actions = acting.actions();
    const offer = PullRequestOffer.of(actions);
    const isKnown = !Object.isNull(actions) && actions.commitId === item.item.changes?.headCommit && actions.unmetRules.length === 0;
    return isKnown && !Object.isNull(offer) && item.isOpen && !item.isFailing && !item.isChecking ? offer.methods : [];
  }
}
