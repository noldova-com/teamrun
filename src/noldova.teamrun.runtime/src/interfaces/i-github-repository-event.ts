/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IGitHubRepositoryEvent {
  readonly id: string;
  readonly number: number;
  readonly isPullRequest: boolean;
  readonly canWrite: boolean;
  readonly isOwn: boolean;
  readonly isOnOwnItem: boolean;
  readonly actorId: string | null;
  readonly isFromFork: boolean;
}
