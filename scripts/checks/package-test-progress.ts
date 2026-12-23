/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";

import { noteStart } from "../probe/signal-probe.ts";

import "@noldova/context.core";
import {
  type DiscoveredTestClass, type DiscoveredTestMethod, type ITestProgressListener, TestClassResult, type TestMethodResult, TestTimeoutException
} from "@noldova/context.testing";

export class PackageTestProgress implements ITestProgressListener {
  private readonly listener: ITestProgressListener;
  private readonly progressFile: string | null;
  private testClass: DiscoveredTestClass | null = null;
  private methodResults: TestMethodResult[] = [];
  private hasTimedOut: boolean = false;
  private running: string | null = null;
  private isRunning: boolean = false;

  public constructor(listener: ITestProgressListener, progressFile: string | null = null) {
    this.listener = listener;
    this.progressFile = progressFile;
  }

  public get isStopping(): boolean {
    return this.hasTimedOut;
  }

  public get moment(): string {
    if (Object.isNull(this.running))
      return "before the first test";
    return this.isRunning ? `during ${this.running}` : `after ${this.running}`;
  }

  public onMethodStarted(testClass: DiscoveredTestClass, method: DiscoveredTestMethod): void {
    if (this.testClass !== testClass) {
      this.testClass = testClass;
      this.methodResults = [];
    }
    this.running = `${testClass.className}.${method.displayName}`;
    noteStart(this.running);
    this.record(true);
    this.listener.onMethodStarted?.(testClass, method);
  }

  public onMethodCompleted(methodResult: TestMethodResult): void {
    this.methodResults.push(methodResult);
    if (methodResult.failure instanceof TestTimeoutException)
      this.hasTimedOut = true;
    this.record(false);
    this.listener.onMethodCompleted?.(methodResult);
  }

  public onClassCompleted(classResult: TestClassResult): void {
    this.testClass = null;
    this.methodResults = [];
    this.listener.onClassCompleted(classResult);
  }

  private record(isRunning: boolean): void {
    this.isRunning = isRunning;
    if (Object.isNull(this.progressFile) || Object.isNull(this.running))
      return;
    try {
      writeFileSync(this.progressFile, JSON.stringify({ test: this.running, isRunning }));
    }
    catch {
      return;
    }
  }

  public complete(classResults: readonly TestClassResult[]): TestClassResult[] {
    if (Object.isNull(this.testClass))
      return [...classResults];
    const stopped = new TestClassResult(this.testClass.packageName, this.testClass.className, this.testClass.filePath, this.methodResults);
    this.onClassCompleted(stopped);
    return [...classResults, stopped];
  }
}
