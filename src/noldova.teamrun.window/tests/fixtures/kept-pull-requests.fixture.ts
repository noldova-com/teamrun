/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { EventName, MethodName, MissingPullRequests, PullRequestEndParams, PullRequestsOpenParams, PushedRepository } from "@noldova/teamrun.protocol";

import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import type { ManualPullRequestTimer } from "./manual-pull-request-timer.fixture";
import { PullRequestSamples } from "./pull-request-samples.fixture";

export class KeptPullRequests {
  private static readonly lookUpInterval: number = 1_800_000;
  private static readonly repository: PushedRepository = new PushedRepository("github.com", "noldova-com/app");

  private readonly context: FakeWindowPartContext;
  private readonly timer: ManualPullRequestTimer;
  private readonly recorded: readonly number[];
  private readonly lookUps: Map<number, number> = new Map();
  private readonly sighted: Map<number, number> = new Map();
  private sightings: number = 0;
  public readonly open: Set<number> = new Set();
  public readonly ends: string[] = [];

  private constructor(context: FakeWindowPartContext, timer: ManualPullRequestTimer, recorded: readonly number[]) {
    this.context = context;
    this.timer = timer;
    this.recorded = recorded;
  }

  public static serve(context: FakeWindowPartContext, timer: ManualPullRequestTimer, ...recorded: readonly number[]): KeptPullRequests {
    const kept = new KeptPullRequests(context, timer, recorded);
    context.answer(MethodName.PullRequestsOpen, t => kept.note(PullRequestsOpenParams.fromJson(t)))
      .answer(MethodName.PullRequestEnd, t => kept.end(PullRequestEndParams.fromJson(t)));
    return kept;
  }

  private note({ path, numbers, isWhole, lookedUp }: PullRequestsOpenParams): JsonValue {
    if (path !== KeptPullRequests.repository.path)
      return new MissingPullRequests([], null, this.sightings).toJson();
    const now = this.timer.now();
    const reopened = numbers.filter(t => this.recorded.includes(t) && !this.open.has(t));
    for (const number of reopened)
      this.open.add(number);
    for (const number of isWhole ? numbers : reopened)
      this.lookUps.delete(number);
    for (const number of numbers)
      this.sighted.set(number, ++this.sightings);
    for (const number of lookedUp)
      this.lookUps.set(number, now + KeptPullRequests.lookUpInterval);
    if (reopened.length > 0)
      this.context.emit(EventName.PullRequestReopened, KeptPullRequests.repository.toJson());
    const left = isWhole ? [...this.open].filter(t => !numbers.includes(t)) : [];
    const times = left.map(t => this.lookUps.get(t) ?? now).filter(t => t > now);
    return new MissingPullRequests(left.filter(t => (this.lookUps.get(t) ?? now) <= now).map(t => PullRequestSamples.created("c1", "app", t, `b${t}`)),
      times.length === 0 ? null : new Date(Math.min(...times)).toISOString(), this.sightings).toJson();
  }

  private end({ url, mergedAt, sightings }: PullRequestEndParams): JsonValue {
    const number = Number(url.slice(url.lastIndexOf("/") + 1));
    if (Object.isNull(mergedAt) && !Object.isNull(sightings) && (this.sighted.get(number) ?? 0) > sightings) {
      this.context.emit(EventName.PullRequestReopened, KeptPullRequests.repository.toJson());
      return null;
    }
    if (this.open.delete(number))
      this.ends.push(`${number} ${Object.isNull(mergedAt) ? "closed" : "merged"}`);
    return null;
  }
}
