/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { HostEventKind } from "../enums/host-event-kind";

export class HostEventKey {
  public readonly host: string;
  public readonly path: string;
  public readonly kind: HostEventKind;
  public readonly pullRequest: number | null;
  public readonly commit: string | null;

  public constructor(host: string, path: string, kind: HostEventKind, pullRequest: number | null, commit: string | null) {
    this.host = host;
    this.path = path;
    this.kind = kind;
    this.pullRequest = pullRequest;
    this.commit = commit;
  }
}
