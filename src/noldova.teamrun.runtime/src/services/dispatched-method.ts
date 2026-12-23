/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { appendFileSync } from "node:fs";
import { PerformanceObserver } from "node:perf_hooks";

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { type IMethodHandler, MethodFailureException, type RequestContext } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { RequestDispatcher } from "@noldova/teamrun.core";
import { Request, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import type { ServiceResponseInfo } from "@noldova/teamrun.services";

import { Resources } from "../resources.js";
import { WireContent } from "./wire-content.js";

export class DispatchedMethod implements IMethodHandler {
  private static readonly CODES: readonly FailureCode[] = Object.values(FailureCode);

  private readonly method: string;
  private readonly dispatcher: RequestDispatcher;

  public constructor(method: string, dispatcher: RequestDispatcher) {
    this.method = method;
    this.dispatcher = dispatcher;
  }

  private static watch(): void {
    const all = globalThis as unknown as { stallWatch?: boolean };
    if (all.stallWatch)
      return;
    all.stallWatch = true;
    const note = (kind: string, at: number, took: number): void => appendFileSync("/home/runner/work/teamrun/teamrun/_build/flake-proof/runtime.jsonl", JSON.stringify({ kind, at, took, pid: process.pid }) + "\n");
    new PerformanceObserver(list => list.getEntries().filter(t => t.duration > 5)
      .forEach(t => note("gc", performance.timeOrigin + t.startTime, t.duration))).observe({ entryTypes: ["gc"] });
    let last = performance.now();
    setInterval(() => {
      const now = performance.now();
      if (now - last > 40)
        note("stall", performance.timeOrigin + last, now - last);
      last = now;
    }, 5).unref();
  }

  public async handleAsync(context: RequestContext): Promise<JsonValue> {
    DispatchedMethod.watch();
    const began = performance.timeOrigin + performance.now();
    if (this.method !== "MessagePage")
      try {
        return await this.answerAsync(context);
      }
      finally {
        appendFileSync("/home/runner/work/teamrun/teamrun/_build/flake-proof/runtime.jsonl", JSON.stringify({ kind: "call", method: this.method, began, ended: performance.timeOrigin + performance.now() }) + "\n");
      }
    const all = globalThis as unknown as { readTiming?: AsyncLocalStorage<object> };
    all.readTiming ??= new AsyncLocalStorage<object>();
    const payload = context.payload as unknown as Record<string, number | null>;
    const timing: Record<string, unknown> = { kind: "page", before: payload["beforeSequence"] ?? null, limit: payload["limit"] ?? null, began };
    try {
      return await all.readTiming.run(timing, () => this.answerAsync(context, timing));
    }
    catch (error) {
      timing["failed"] = String(error).slice(0, 80);
      throw error;
    }
    finally {
      timing["ended"] = performance.timeOrigin + performance.now();
      appendFileSync("/home/runner/work/teamrun/teamrun/_build/flake-proof/runtime.jsonl", JSON.stringify(timing) + "\n");
    }
  }

  private async answerAsync(context: RequestContext, timing: Record<string, unknown> = {}): Promise<JsonValue> {
    const response = await this.dispatcher.dispatch(new Request(Resources.requestId, this.method, context.payload), context.signal);
    if (!Object.isNull(response.info))
      throw new MethodFailureException(DispatchedMethod.toFailure(response.info));
    timing["dispatched"] = performance.timeOrigin + performance.now();
    const reply = DispatchedMethod.replyOf(this.method, context.payload, response.payload);
    timing["replied"] = performance.timeOrigin + performance.now();
    return reply;
  }

  public static replyOf(method: string, payload: JsonValue, result: JsonValue): JsonValue {
    const reply = WireContent.replyOf(method, payload, result);
    const length = WireContent.lengthOf(reply);
    const limit = ProtocolResources.frameLength - Resources.frameMargin;
    if (length > limit)
      throw new MethodFailureException(new Failure(FailureCode.FrameTooLarge, Resources.formatReplyTooLarge(method, length, limit),
        { [Resources.errorField]: FailureCode.FrameTooLarge, [Resources.argumentsField]: [method] }));
    return reply;
  }

  public static failureOf(error: unknown): MethodFailureException {
    return new MethodFailureException(DispatchedMethod.toFailure(RequestDispatcher.describe(error)));
  }

  private static toFailure(info: ServiceResponseInfo): Failure {
    const code = DispatchedMethod.CODES.find(t => t === info.name) ?? FailureCode.Internal;
    return new Failure(code, info.message, { [Resources.errorField]: info.name, [Resources.argumentsField]: [...info.arguments] });
  }
}
