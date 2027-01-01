/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { CreatedPullRequestList, MethodName, PullRequestEndParams, PullRequestsOpenParams } from "@noldova/teamrun.protocol";

import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PullRequestSamples } from "./pull-request-samples.fixture";

export class KeptPullRequests {
  private readonly recorded: readonly number[];
  public readonly open: Set<number> = new Set();
  public readonly ends: string[] = [];

  private constructor(recorded: readonly number[]) {
    this.recorded = recorded;
  }

  public static serve(context: FakeWindowPartContext, ...recorded: readonly number[]): KeptPullRequests {
    const kept = new KeptPullRequests(recorded);
    context.answer(MethodName.PullRequestsOpen, t => kept.note(PullRequestsOpenParams.fromJson(t)))
      .answer(MethodName.PullRequestEnd, t => kept.end(PullRequestEndParams.fromJson(t)));
    return kept;
  }

  private note({ numbers, isWhole }: PullRequestsOpenParams): JsonValue {
    for (const number of numbers.filter(t => this.recorded.includes(t)))
      this.open.add(number);
    const left = isWhole ? [...this.open].filter(t => !numbers.includes(t)) : [];
    return new CreatedPullRequestList(left.map(t => PullRequestSamples.created("c1", "app", t, `b${t}`))).toJson();
  }

  private end({ url, mergedAt }: PullRequestEndParams): JsonValue {
    const number = Number(url.slice(url.lastIndexOf("/") + 1));
    if (this.open.delete(number))
      this.ends.push(`${number} ${Object.isNull(mergedAt) ? "closed" : "merged"}`);
    return null;
  }
}
