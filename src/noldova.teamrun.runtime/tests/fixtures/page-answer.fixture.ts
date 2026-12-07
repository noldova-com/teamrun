/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IncomingHttpHeaders } from "node:http";

export class PageAnswer {
  public readonly status: number;
  public readonly headers: IncomingHttpHeaders;
  public readonly body: string;

  public constructor(status: number, headers: IncomingHttpHeaders, body: string) {
    this.status = status;
    this.headers = headers;
    this.body = body;
  }
}
