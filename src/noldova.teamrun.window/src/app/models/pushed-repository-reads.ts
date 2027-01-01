/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PushedRepository } from "@noldova/teamrun.protocol";

import type { KnownCommits } from "./known-commits";
import type { OpenPullRequest } from "./open-pull-request";
import type { TextTry } from "./text-try";

export class PushedRepositoryReads {
  public readonly repository: PushedRepository;
  public cancel: (() => void) | null = null;
  public isReading: boolean = false;
  public isOwed: boolean = false;
  public isHeld: boolean = false;
  public isLarge: boolean = false;
  public isForgotten: boolean = false;
  public push: number = 0;
  public readonly askedBranches: Map<string, string> = new Map();
  public readonly forks: Map<PushedRepositoryReads, string> = new Map();
  public original: PushedRepositoryReads | null = null;
  public isOriginKnown: boolean = false;
  public isOriginPutOff: boolean = false;
  public readAt: number = 0;
  public commits: Map<string, KnownCommits> = new Map();
  public commitReads: number = 0;
  public readonly unreadTexts: Map<string, OpenPullRequest> = new Map();
  public readonly textTries: Map<string, TextTry> = new Map();
  public readonly textDeadlines: Set<number> = new Set();
  public textFailure: string | null = null;
  public endFailures: number = 0;
  public endRetryAt: number | null = null;
  public isReopened: boolean = false;
  public dueAt: number = 0;
  public failures: number = 0;
  public open: ReadonlySet<number> | null = null;
  public isWhole: boolean = true;
  public readonly found: Map<string, number> = new Map();
  public failure: string | null = null;

  public constructor(repository: PushedRepository) {
    this.repository = repository;
  }
}
