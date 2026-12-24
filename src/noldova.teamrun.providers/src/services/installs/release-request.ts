/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class ReleaseRequest {
  public static async send(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(url, init);
    }
    catch (error) {
      if (!ReleaseRequest.isDropped(error))
        throw error;
      return fetch(url, init);
    }
  }

  private static isDropped(error: unknown): boolean {
    const cause = error instanceof TypeError ? error.cause : null;
    return cause instanceof Error && "code" in cause && Resources.droppedConnectionCodes.includes(String(cause.code));
  }
}
