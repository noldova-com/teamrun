/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import type { IMethodHandler, RequestContext } from "@noldova/desktop.runtime";

export class RecordingMethod implements IMethodHandler {
  public readonly requests: RequestContext[];
  private readonly answer: () => Promise<JsonValue>;

  public constructor(answer: () => Promise<JsonValue>, requests: RequestContext[] = []) {
    this.answer = answer;
    this.requests = requests;
  }

  public get payloads(): JsonValue[] {
    return this.requests.map(t => t.payload);
  }

  public static answering(value: JsonValue, requests: RequestContext[] = []): RecordingMethod {
    return new RecordingMethod(() => Promise.resolve(value), requests);
  }

  public static refusing(refusal: Error): RecordingMethod {
    return new RecordingMethod(() => Promise.reject(refusal));
  }

  public handleAsync(request: RequestContext): Promise<JsonValue> {
    this.requests.push(request);
    return this.answer();
  }
}
