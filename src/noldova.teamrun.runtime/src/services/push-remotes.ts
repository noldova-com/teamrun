/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { type IPushRemotes, PushRemote } from "@noldova/teamrun.core";

import type { IGitRepositories } from "../interfaces/i-git-repositories.js";
import { Resources } from "../resources.js";

export class PushRemotes implements IPushRemotes {
  private readonly find: () => IGitRepositories | null;

  public constructor(find: () => IGitRepositories | null) {
    this.find = find;
  }

  public get isReady(): boolean {
    return !Object.isNull(this.find());
  }

  public get hasMessages(): boolean {
    return !Object.isUndefined(this.find()?.readPushedMessagesAsync);
  }

  public async readAsync(folder: string, remote: string): Promise<PushRemote | null> {
    try {
      const address = await this.find()?.readRemoteAsync(folder, remote, AbortSignal.timeout(Resources.pushRemoteTimeout)) ?? null;
      return Object.isNull(address) || Object.isNull(address.host) || Object.isNull(address.path) ? null : new PushRemote(address.host, address.path);
    }
    catch (error) {
      if (error instanceof MethodFailureException && error.failure.code === FailureCode.NotFound)
        return null;
      throw error;
    }
  }

  public async readMessagesAsync(folder: string, remote: string, branch: string, commitId: string,
    previousCommitId: string | null): Promise<readonly string[] | null> {
    const reading = this.find()?.readPushedMessagesAsync?.(folder, remote, branch, commitId, AbortSignal.timeout(Resources.pushRemoteTimeout), previousCommitId);
    if (Object.isUndefined(reading))
      throw new MethodFailureException(new Failure(FailureCode.Unavailable, Resources.gitMessagesGone));
    return await reading;
  }
}
