/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PassThrough } from "node:stream";

import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import type { OwnedProcess } from "@noldova/desktop.runtime";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { VoiceFolder, VoiceProcess } from "@noldova/teamrun.runtime";

import { FakeOwnedProcess } from "../../fixtures/fake-owned-process.fixture.js";
import { MemoryModuleDatabase } from "../../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../../fixtures/recording-part-context.fixture.js";

@TestClass
export class VoiceProcessTests {
  private readonly started: FakeOwnedProcess[] = [];
  private readonly answers: string[] = [];
  private ends: number = 0;

  @TestMethod
  @TestData("linux", false)
  @TestData("darwin", true)
  public async startsOneProcessForSeveralMessagesThroughTheSystemsBlockOnMacOs(platform: NodeJS.Platform, boxed: boolean): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);
    const voice = this.process(context, new ManualTimer(), platform);

    await Promise.all([voice.tellAsync('{"id":"a"}'), voice.tellAsync('{"id":"b"}'), voice.tellAsync('{"id":"c"}')]);

    const request = context.requests[0];
    Assert.areEqual(1, context.requests.length);
    Assert.areEqual('{"id":"a"}\n{"id":"b"}\n{"id":"c"}\n', VoiceProcessTests.sentTo(this.started[0]));
    Assert.areEqual(boxed, request?.program === "/usr/bin/sandbox-exec");
    Assert.areEqual(boxed, request?.arguments.some(t => t.includes("(deny network*)")) === true);
    Assert.areEqual("/voice", request?.arguments.at(-1));
  }

  @TestMethod
  public async passesOnItsAnswersAndKeepsItsErrorsOutOfTheLog(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);
    const voice = this.process(context);
    await voice.tellAsync('{"id":"a"}');

    this.write(0, "errors", "a secret sentence\n");
    this.write(0, "output", '{"id":"first"}\n');
    await this.untilAsync(() => this.answers.length > 0);

    Assert.areEqual("first", this.answers.join());
    Assert.areEqual(0, context.lines.length);
  }

  @TestMethod
  @TestData("not json\n")
  @TestData("[1]\n")
  @TestData("")
  public async stopsAfterAnAnswerItCannotTakeAndStartsAgainOnceThatProcessEnded(answer: string): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.process(this.context(database));
    await voice.tellAsync('{"id":"a"}');

    this.write(0, "output", answer.length > 0 ? answer : "x".repeat(4 * 1024 * 1024 + 1));
    await this.untilAsync(() => this.ends === 1);
    this.write(0, "output", '\n{"id":"late"}\n');
    await voice.tellAsync('{"id":"b"}');
    this.write(1, "output", '{"id":"next"}\n');
    await this.untilAsync(() => this.answers.length > 0);

    Assert.areEqual("next", this.answers.join());
    Assert.areEqual("1,0", this.started.map(t => t.stops).join());
  }

  @TestMethod
  public async stopsAfterFiveMinutesWithoutAMessageOrAnAnswer(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const timer = new ManualTimer();
    const voice = this.process(this.context(database), timer);
    await voice.tellAsync('{"id":"a"}');
    timer.advance(200_000);
    this.write(0, "output", '{"id":"first"}\n');
    await this.untilAsync(() => this.answers.length > 0);
    timer.advance(299_999);
    const before = this.started[0]?.stops;
    timer.advance(1);
    await this.untilAsync(() => this.started[0]?.stops === 1);

    Assert.areEqual("0,1", [before, this.ends].join());
  }

  @TestMethod
  public async tellsThatItDidNotStartAndTriesAgainWithTheNextMessage(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);
    const starts = context.startProcess;
    context.startProcess = () => Promise.reject(new Error("no program"));
    const voice = this.process(context);

    const refused = await Assert.throwsAsync(() => voice.tellAsync('{"id":"a"}'), Error);
    context.startProcess = starts;
    await voice.tellAsync('{"id":"b"}');

    Assert.areEqual("no program", refused.message);
    Assert.areEqual("1,1", [this.ends, this.started.length].join());
  }

  @TestMethod
  public async keepsTheNextProcessWhenTheStartItWasStoppedInFails(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);
    const starts = context.startProcess;
    const first = Promise.withResolvers<OwnedProcess>();
    context.startProcess = () => first.promise;
    const voice = this.process(context);
    const told = Assert.throwsAsync(() => voice.tellAsync('{"id":"a"}'), Error);
    await this.untilAsync(() => context.requests.length === 1);

    const stopped = voice.stopAsync();
    const next = voice.tellAsync('{"id":"b"}');
    context.startProcess = starts;
    first.reject(new Error("no program"));
    await Promise.all([told, stopped, next]);
    await voice.tellAsync('{"id":"c"}');

    Assert.areEqual(1, this.started.length);
    Assert.areEqual('{"id":"b"}\n{"id":"c"}\n', VoiceProcessTests.sentTo(this.started[0]));
  }

  @TestMethod
  @TestData(0, "one chunk")
  @TestData(0, "two chunks")
  @TestData(1, "one chunk")
  @TestData(1, "two chunks")
  public async takesAnAnswerAtItsLimitAndStopsAfterAWholeOneThatIsAByteLonger(over: number, way: string): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.process(this.context(database));
    await voice.tellAsync('{"id":"a"}');
    const line = `${JSON.stringify({ id: "x".repeat(4 * 1024 * 1024 - 9 + over) })}\n`;

    for (const piece of way === "one chunk" ? [line] : [line.slice(0, -5), line.slice(-5)])
      this.write(0, "output", piece);
    await this.untilAsync(() => this.answers.length + this.ends > 0);
    await voice.tellAsync('{"id":"b"}');

    Assert.areEqual(`${String(1 - over)},${String(over)}`, [this.answers.length, this.ends].join());
    Assert.areEqual(1 + over, this.started.length);
  }

  @TestMethod
  public async sendsNothingToAProcessThatCameAfterItsStop(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);
    const starts = context.startProcess;
    const first = Promise.withResolvers<OwnedProcess>();
    context.startProcess = () => first.promise;
    const voice = this.process(context);
    const told = voice.tellAsync('{"id":"a"}');
    await this.untilAsync(() => context.requests.length === 1);

    const stopped = voice.stopAsync();
    context.startProcess = starts;
    const late = new FakeOwnedProcess(7, "voice", new PassThrough());
    first.resolve(late);
    await Promise.all([told, stopped]);

    Assert.areEqual("", VoiceProcessTests.sentTo(late));
    Assert.areEqual("1,1,0", [late.stops, this.ends, this.started.length].join());
  }

  @TestMethod
  public async doesNotStartAfterAStopThatCameWhileTheOneBeforeWasEnding(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);
    const voice = this.process(context);
    await voice.tellAsync('{"id":"a"}');

    const first = voice.stopAsync();
    const told = voice.tellAsync('{"id":"b"}');
    const second = voice.stopAsync();
    await Promise.all([first, told, second]);

    Assert.areEqual("1,2", [this.started.length, this.ends].join());
  }

  @TestMethod
  public async stopsAProcessWhoseInputFailsAndSendsTheNextMessageToAnother(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.process(this.context(database));
    await voice.tellAsync('{"id":"a"}');

    this.started[0]?.input.destroy(new Error("closed"));
    await this.untilAsync(() => this.ends === 1);
    await voice.tellAsync('{"id":"b"}');

    Assert.areEqual("1,0", this.started.map(t => t.stops).join());
    Assert.areEqual('{"id":"b"}\n', VoiceProcessTests.sentTo(this.started[1]));
  }

  @TestMethod
  public async stopsAProcessWhoseInputThrowsAndSendsTheNextMessageToAnother(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.process(this.context(database));
    await voice.tellAsync('{"id":"a"}');
    const input = this.started[0]?.input;
    Assert.isInstanceOf(input, PassThrough);
    input.write = () => {
      throw new Error("no room");
    };

    await Promise.all([voice.tellAsync('{"id":"b"}'), voice.tellAsync('{"id":"c"}')]);
    await voice.tellAsync('{"id":"d"}');

    Assert.areEqual("1,0", this.started.map(t => t.stops).join());
    Assert.areEqual(1, this.ends);
    Assert.areEqual('{"id":"d"}\n', VoiceProcessTests.sentTo(this.started[1]));
  }

  @TestMethod
  public async takesAMessageAtItsLimitAndStartsNothingForALongerOne(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.process(this.context(database));
    const line = JSON.stringify({ id: "x".repeat(1024 * 1024 - 1 - JSON.stringify({ id: "" }).length) });

    await Assert.throwsAsync(() => voice.tellAsync(`${line} `), ArgumentException);
    const before = this.started.length;
    await voice.tellAsync(line);

    Assert.areEqual("0,1,0", [before, this.started.length, this.ends].join());
    Assert.areEqual(1024 * 1024, VoiceProcessTests.sentTo(this.started[0]).length);
  }

  @TestMethod
  public async tellsThatItsProcessEndedByItselfAndStartsAnother(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.process(this.context(database));
    await voice.tellAsync('{"id":"a"}');

    await this.started[0]?.stopAsync();
    await this.untilAsync(() => this.ends === 1);
    await voice.tellAsync('{"id":"b"}');

    Assert.areEqual("1,2,1", [this.ends, this.started.length, this.started[0]?.stops].join());
  }

  private context(database: MemoryModuleDatabase): RecordingPartContext {
    const context = new RecordingPartContext("/module", database, "/work");
    context.startProcess = () => {
      const started = new FakeOwnedProcess(this.started.length + 1, "voice", new PassThrough());
      this.started.push(started);
      return Promise.resolve(started);
    };
    return context;
  }

  private process(context: RecordingPartContext, timer: ManualTimer = new ManualTimer(), platform: NodeJS.Platform = "linux"): VoiceProcess {
    return new VoiceProcess(context, new VoiceFolder("/voice"), (t: JsonReader) => this.answers.push(t.readString("id")), () => this.ends++, timer, platform);
  }

  private write(index: number, stream: "errors" | "output", text: string): void {
    const target = this.started[index]?.[stream];
    Assert.isInstanceOf(target, PassThrough);
    target.write(text);
  }

  private async untilAsync(holds: () => boolean): Promise<void> {
    const end = performance.now() + 10_000;
    while (!holds()) {
      Assert.isTrue(performance.now() < end, "The speech process didn't get there in time.");
      await new Promise(resolve => setImmediate(resolve));
    }
  }

  private static sentTo(started: FakeOwnedProcess | undefined): string {
    const input = started?.input;
    Assert.isInstanceOf(input, PassThrough);
    const chunks: string[] = [];
    for (let chunk: unknown = input.read(); !Object.isNull(chunk); chunk = input.read())
      chunks.push(String(chunk));
    return chunks.join("");
  }
}
