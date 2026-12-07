/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import type { IMethodHandler, RequestContext } from "@noldova/desktop.runtime";

export class RecordingMethod implements IMethodHandler {
  private readonly answer: () => Promise<JsonValue>;
  public readonly requests: RequestContext[];

  public constructor(answer: () => Promise<JsonValue>, requests: RequestContext[] = []) {
    this.answer = answer;
    this.requests = requests;
  }

  public get payloads(): JsonObject[] {
    return this.requests.map(t => JsonReader.fromValue(t.payload).toJson());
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
