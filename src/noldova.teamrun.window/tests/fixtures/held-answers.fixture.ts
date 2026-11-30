/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";

import { DeferredResponse } from "./deferred-response.fixture";

export class HeldAnswers {
  private readonly answers: DeferredResponse[] = [];

  public get count(): number {
    return this.answers.length;
  }

  public next(): Promise<JsonValue> {
    const answer = new DeferredResponse();
    this.answers.push(answer);
    return answer.promise;
  }

  public resolve(index: number, value: JsonValue): void {
    this.at(index).resolve(value);
  }

  public reject(index: number, error: unknown): void {
    this.at(index).reject(error);
  }

  private at(index: number): DeferredResponse {
    const answer = this.answers.at(index);
    if (Object.isUndefined(answer))
      throw new Error(`No request ${index} is held; ${this.answers.length} were asked.`);
    return answer;
  }
}
