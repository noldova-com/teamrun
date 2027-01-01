/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";
import { PassThrough } from "node:stream";

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { type IHearingListener, type ISpeechListener, VoiceFolder, VoiceService } from "@noldova/teamrun.runtime";

import { FakeOwnedProcess } from "../../fixtures/fake-owned-process.fixture.js";
import { MemoryModuleDatabase } from "../../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../../fixtures/recording-part-context.fixture.js";

@TestClass
export class VoiceServiceTests {
  private readonly started: { readonly process: FakeOwnedProcess; readonly output: PassThrough }[] = [];
  private readonly told: string[] = [];
  private readonly timer: ManualTimer = new ManualTimer();

  @TestMethod
  public async existsOnlyWhileSwitchedOnAndIsOff(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);

    const usual = VoiceService.of(context);
    const on = VoiceService.of(context, true);
    on?.hear("a", "AAAA", this.hearing("a"));
    await this.untilAsync(() => this.started.length === 1);
    await on?.stopAsync();

    Assert.isNull(usual);
    Assert.areEqual(join("/module", "voice"), context.requests[0]?.arguments.at(-1));
  }

  @TestMethod
  public async passesWordsAndSoundOnUntilTheirEnd(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    voice.hear("a", "AAAA", this.hearing("a"));
    voice.endHearing("a");
    voice.say("b", 0, "Hello.", this.speech("b"));
    voice.endSaying("b");
    await this.untilAsync(() => this.started.length === 1);

    this.answer(0, { type: "Heard", id: "a", certain: "one", possible: "two", end: false }, { type: "Heard", id: "a", certain: "one two", possible: "", end: true },
      { type: "Heard", id: "a", certain: "late", possible: "", end: true }, { type: "Sound", id: "b", index: 0, sound: "BBBB" }, { type: "Said", id: "b" },
      { type: "Sound", id: "b", index: 1, sound: "late" }, { type: "Said", id: "b" }, { type: "Other", id: "b" });
    await this.untilAsync(() => this.told.length === 4);
    await voice.stopAsync();

    Assert.areEqual("a one+two false;a one two+ true;b 0 BBBB;b ended", this.told.join(";"));
    Assert.areEqual("Hear a,HearEnd a,Say b,SayEnd b", this.sent(0));
  }

  @TestMethod
  public async failsOnlyTheOneTheProcessCouldNotDo(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    voice.hear("a", "AAAA", this.hearing("a"));
    voice.say("b", 0, "Hello.", this.speech("b"));
    await this.untilAsync(() => this.started.length === 1);

    this.answer(0, { type: "Failed", id: "a", text: "no model" }, { type: "Sound", id: "b", index: 0, sound: "BBBB" });
    await this.untilAsync(() => this.told.length === 2);

    Assert.areEqual("a failed: no model;b 0 BBBB", this.told.join(";"));
  }

  @TestMethod
  public async failsAfterAMinuteWithoutAnAnswerAndStartsAgainWithTheNextUse(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    voice.hear("a", "AAAA", this.hearing("a"));
    voice.endHearing("a");
    voice.say("b", 0, "Hello.", this.speech("b"));
    await this.untilAsync(() => this.started.length === 1);
    this.timer.advance(50_000);
    this.answer(0, { type: "Sound", id: "b", index: 0, sound: "BBBB" });
    await this.untilAsync(() => this.told.length === 1);
    this.timer.advance(59_999);
    await new Promise(resolve => setImmediate(resolve));
    const before = this.told.length;
    this.timer.advance(1);
    await this.untilAsync(() => this.told.length === 3);
    voice.say("c", 0, "Again.", this.speech("c"));
    await this.untilAsync(() => this.started.length === 2);
    this.answer(1, { type: "Said", id: "c" });
    await this.untilAsync(() => this.told.length === 4);

    Assert.areEqual(1, before);
    Assert.areEqual("b 0 BBBB;a failed: The speech process ended before it answered.;b failed: The speech process ended before it answered.;c ended", this.told.join(";"));
    Assert.areEqual(1, this.started[0]?.process.stops);
  }

  @TestMethod
  public async stopsASpeechWithoutWaitingForIt(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    voice.say("b", 0, "Hello.", this.speech("b"));
    voice.endSaying("b");
    voice.stopSaying("b");
    voice.stopSaying("b");
    voice.endSaying("b");
    voice.endHearing("a");
    await this.untilAsync(() => this.started.length === 1);
    this.timer.advance(60_000);
    await new Promise(resolve => setImmediate(resolve));

    Assert.areEqual("Say b,SayEnd b,SayStop b", this.sent(0));
    Assert.areEqual(0, this.told.length);
    Assert.areEqual(0, this.started[0]?.process.stops);
  }

  @TestMethod
  public async failsWhatWaitsWhenTheProcessDoesNotStartOrAnswersWithoutAField(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);
    const starts = context.startProcess;
    context.startProcess = () => Promise.reject(new Error("no program"));
    const voice = this.service(context);

    voice.hear("a", "AAAA", this.hearing("a"));
    await this.untilAsync(() => this.told.length === 1);
    context.startProcess = starts;
    voice.hear("b", "AAAA", this.hearing("b"));
    await this.untilAsync(() => this.started.length === 1);
    this.answer(0, { type: "Heard", id: "b" });
    await this.untilAsync(() => this.told.length === 2);

    Assert.areEqual("a,b", this.told.map(t => t.split(" ")[0]).join());
    Assert.isTrue(this.told.every(t => t.includes("ended before it answered")));
  }

  @TestMethod
  public takesNoSoundOrTextPastItsLimit(): void {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);
    const voice = this.service(context);

    Assert.throws(() => voice.hear("a", "A".repeat(1024 * 1024 + 1), this.hearing("a")), ArgumentException);
    Assert.throws(() => voice.say("b", 0, "b".repeat(501), this.speech("b")), ArgumentException);

    Assert.areEqual(0, context.requests.length);
  }

  private context(database: MemoryModuleDatabase): RecordingPartContext {
    const context = new RecordingPartContext("/module", database, "/work");
    context.startProcess = () => {
      const output = new PassThrough();
      const process = new FakeOwnedProcess(this.started.length + 1, "voice", output);
      this.started.push({ process, output });
      return Promise.resolve(process);
    };
    return context;
  }

  private service(context: RecordingPartContext): VoiceService {
    return new VoiceService(context, new VoiceFolder("/voice"), this.timer);
  }

  private hearing(id: string): IHearingListener {
    return { heard: (t, isEnd) => this.told.push(`${id} ${t.certain}+${t.possible} ${String(isEnd)}`), failed: t => this.told.push(`${id} failed: ${t}`) };
  }

  private speech(id: string): ISpeechListener {
    return { said: (index, sound) => this.told.push(`${id} ${String(index)} ${sound}`), ended: () => this.told.push(`${id} ended`), failed: t => this.told.push(`${id} failed: ${t}`) };
  }

  private answer(index: number, ...messages: readonly object[]): void {
    this.started[index]?.output.write(messages.map(t => `${JSON.stringify(t)}\n`).join(""));
  }

  private sent(index: number): string {
    const input = this.started[index]?.process.input;
    Assert.isInstanceOf(input, PassThrough);
    const chunks: string[] = [];
    for (let chunk: unknown = input.read(); !Object.isNull(chunk); chunk = input.read())
      chunks.push(String(chunk));
    return chunks.join("").trim().split("\n").map(t => {
      const message: unknown = JSON.parse(t);
      Assert.isTrue(typeof message === "object" && !Object.isNull(message) && "type" in message && "id" in message);
      return `${String(message.type)} ${String(message.id)}`;
    }).join();
  }

  private async untilAsync(holds: () => boolean): Promise<void> {
    const end = performance.now() + 10_000;
    while (!holds()) {
      Assert.isTrue(performance.now() < end, "The speech service didn't get there in time.");
      await new Promise(resolve => setImmediate(resolve));
    }
  }
}
