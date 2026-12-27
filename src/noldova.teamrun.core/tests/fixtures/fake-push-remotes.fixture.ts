/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { basename } from "node:path";

import { type IPushRemotes, PushRemote } from "@noldova/teamrun.core";

export class FakePushRemotes implements IPushRemotes {
  public isReady: boolean = true;
  public failure: Error | null = null;
  public onRead: (() => void) | null = null;
  public readonly unknown: Set<string> = new Set();
  public hasMessages: boolean = true;
  public messagesFailure: Error | null = null;
  public onMessages: (() => void) | null = null;
  public readonly messages: Map<string, readonly string[]> = new Map();
  public readonly asked: string[] = [];

  public readAsync(folder: string): Promise<PushRemote | null> {
    this.onRead?.();
    if (!Object.isNull(this.failure))
      return Promise.reject(this.failure);
    const name = basename(folder).replace(/-\d+$/u, "");
    return Promise.resolve(this.unknown.has(name) ? null : new PushRemote("github.com", `noldova-com/${name}`));
  }

  public readMessagesAsync(folder: string, remote: string, branch: string, commitId: string): Promise<readonly string[] | null> {
    this.asked.push(`${basename(folder)} ${remote}/${branch} ${commitId}`);
    this.onMessages?.();
    return Object.isNull(this.messagesFailure) ? Promise.resolve(this.messages.get(branch) ?? null) : Promise.reject(this.messagesFailure);
  }
}
