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
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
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
    on?.hear(this.hearing("a")).add("AAAA");
    await this.untilAsync(() => this.started.length === 1);
    await on?.stopAsync();

    Assert.isNull(usual);
    Assert.areEqual(join("/module", "voice"), context.requests[0]?.arguments.at(-1));
  }

  @TestMethod
  public async passesWordsAndSoundOnUntilTheirEnd(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    const a = voice.hear(this.hearing("a"));
    const b = voice.say(this.speech("b"));
    a.add("AAAA");
    a.end();
    a.end();
    a.add("AAAA");
    b.say("Hello.");
    b.end();
    b.end();
    b.say("Late.");
    await this.untilAsync(() => this.started.length === 1);

    this.answer(0, VoiceServiceTests.heard(a.id, "one", "two", false), VoiceServiceTests.heard(a.id, "one two", "", true), VoiceServiceTests.heard(a.id, "late", "", true),
      VoiceServiceTests.sound(b.id, 0, false), VoiceServiceTests.sound(b.id, 0, true), { type: "Said", id: b.id }, VoiceServiceTests.sound(b.id, 0, false), { type: "Said", id: b.id });
    await this.untilAsync(() => this.told.length === 5);
    a.add("AAAA");
    a.end();
    b.say("Late.");
    b.end();
    b.stop();
    await voice.stopAsync();

    Assert.areEqual("a one+two false;a one two+ true;b 0 BBBB;b 0 BBBB;b ended", this.told.join(";"));
    Assert.areEqual("Hear 1,HearEnd 1,Say 2,SayEnd 2", this.sent(0));
    Assert.areEqual(1, this.started.length);
  }

  @TestMethod
  public async failsOnlyTheOneTheProcessCouldNotDoAndStopsTheRestOfAFailedSpeech(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    const a = voice.hear(this.hearing("a"));
    const b = voice.say(this.speech("b"));
    const c = voice.say(this.speech("c"));
    a.add("AAAA");
    b.say("One.");
    b.say("Two.");
    c.say("Three.");
    await this.untilAsync(() => this.started.length === 1);

    this.answer(0, { type: "Failed", id: a.id }, { type: "Failed", id: b.id }, VoiceServiceTests.sound(b.id, 1, true), VoiceServiceTests.sound(c.id, 0, true));
    await this.untilAsync(() => this.told.length === 3);

    Assert.areEqual("a failed: The speech process couldn't do it.;b failed: The speech process couldn't do it.;c 0 BBBB", this.told.join(";"));
    Assert.areEqual("Hear 1,Say 2,Say 2,Say 3,SayStop 2", this.sent(0));
    Assert.areEqual(0, this.started[0]?.process.stops);
  }

  @TestMethod
  public async keepsLateAnswersOfAStoppedOrFailedRequestFromTheNextOne(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    const first = voice.say(this.speech("first"));
    const heard = voice.hear(this.hearing("heard"));
    first.say("One.");
    first.end();
    heard.add("AAAA");
    await this.untilAsync(() => this.started.length === 1);
    this.answer(0, { type: "Failed", id: heard.id });
    await this.untilAsync(() => this.told.length === 1);
    first.stop();
    first.stop();
    const second = voice.say(this.speech("second"));
    const again = voice.hear(this.hearing("again"));
    second.say("Two.");
    second.end();
    again.add("AAAA");

    this.answer(0, VoiceServiceTests.sound(first.id, 0, true), { type: "Said", id: first.id }, { type: "Failed", id: first.id }, VoiceServiceTests.heard(heard.id, "old", "", false),
      VoiceServiceTests.heard(again.id, "new", "", false), VoiceServiceTests.sound(second.id, 0, true), { type: "Said", id: second.id });
    await this.untilAsync(() => this.told.length === 4);

    Assert.areEqual("heard failed: The speech process couldn't do it.;again new+ false;second 0 BBBB;second ended", this.told.join(";"));
    Assert.areEqual(0, this.started[0]?.process.stops);
  }

  @TestMethod
  public async failsEverythingAMinuteAfterAnEndWithoutAnAnswerThoughOthersEndOrAreAnsweredMeanwhile(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    const a = voice.hear(this.hearing("a"));
    const b = voice.hear(this.hearing("b"));
    const c = voice.say(this.speech("c"));
    a.add("AAAA");
    b.add("AAAA");
    a.end();
    c.say("Hello.");
    await this.untilAsync(() => this.started.length === 1);
    this.timer.advance(50_000);
    b.end();
    c.end();
    this.answer(0, VoiceServiceTests.sound(c.id, 0, true), VoiceServiceTests.heard(b.id, "one", "", false));
    await this.untilAsync(() => this.told.length === 2);
    await this.advanceAsync(9_999);
    const before = this.told.length;
    await this.advanceAsync(1);
    await this.untilAsync(() => this.told.length === 5);
    const next = voice.say(this.speech("next"));
    next.end();
    await this.untilAsync(() => this.started.length === 2);
    this.answer(1, { type: "Said", id: next.id });
    await this.untilAsync(() => this.told.length === 6);

    Assert.areEqual(2, before);
    Assert.areEqual("a failed,b failed,c failed,next ended", this.told.slice(2).map(t => t.split(":")[0]).join());
    Assert.areEqual(1, this.started[0]?.process.stops);
  }

  @TestMethod
  public async givesTheWaitingDictationAnotherMinuteWithEachOfItsOwnAnswers(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    const a = voice.hear(this.hearing("a"));
    a.add("AAAA");
    a.end();
    await this.untilAsync(() => this.started.length === 1);
    this.timer.advance(50_000);
    this.answer(0, VoiceServiceTests.heard(a.id, "one", "", false));
    await this.untilAsync(() => this.told.length === 1);
    await this.advanceAsync(59_999);
    const before = this.told.length;
    await this.advanceAsync(1);
    await this.untilAsync(() => this.told.length === 2);

    Assert.areEqual(1, before);
  }

  @TestMethod
  public async timesASpeechOnlyOnceTheOneBeforeItIsDoneOrStopped(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    const [first, second, third] = ["first", "second", "third"].map(t => voice.say(this.speech(t)));
    for (const speech of [first, second, third])
      speech?.say("Hello.");
    await this.untilAsync(() => this.started.length === 1);
    await this.advanceAsync(50_000);
    this.answer(0, VoiceServiceTests.sound(first?.id, 0, false));
    await this.untilAsync(() => this.told.length === 1);
    await this.advanceAsync(50_000);
    third?.stop();
    this.answer(0, VoiceServiceTests.sound(first?.id, 0, true));
    await this.untilAsync(() => this.told.length === 2);
    await this.advanceAsync(59_999);
    const before = this.told.length;
    await this.advanceAsync(1);
    await this.untilAsync(() => this.told.length === 4);

    Assert.areEqual(2, before);
    Assert.areEqual("first failed,second failed", this.told.slice(2).map(t => t.split(":")[0]).join());
  }

  @TestMethod
  public async waitsForNothingAfterTheOnlySpeechStopped(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    const speech = voice.say(this.speech("b"));
    speech.say("Hello.");
    speech.end();
    speech.stop();
    voice.say(this.speech("never")).stop();
    await this.untilAsync(() => this.started.length === 1);
    await this.advanceAsync(60_000);

    Assert.areEqual("Say 1,SayEnd 1,SayStop 1", this.sent(0));
    Assert.areEqual(0, this.told.length);
    Assert.areEqual(0, this.started[0]?.process.stops);
  }

  @TestMethod
  @TestData({ type: "Other", id: "1" })
  @TestData({ type: "Said", id: "1" })
  @TestData({ type: "Heard", id: "1" })
  @TestData({ type: "Heard", id: "1", certain: "", possible: "", end: true })
  @TestData({ type: "Other", id: "2" })
  @TestData({ type: "Said", id: "2" })
  @TestData({ type: "Sound", id: "2", index: 1, sound: "", end: false })
  @TestData({ type: "Sound", id: "3", index: 0, sound: "", end: false })
  @TestData({ type: "Said", id: "4" })
  @TestData({ type: "Said", id: "none" })
  @TestData({ type: "Said", id: "0" })
  @TestData({ type: "Said" })
  public async failsEverythingAfterAnAnswerThatDoesNotFitWhatWasAsked(answer: object): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    voice.hear(this.hearing("a")).add("AAAA");
    for (const name of ["b", "c"]) {
      const speech = voice.say(this.speech(name));
      speech.say("Hello.");
      speech.end();
    }
    await this.untilAsync(() => this.started.length === 1);

    this.answer(0, answer);
    await this.untilAsync(() => this.told.length === 3);

    Assert.areEqual(1, this.started[0]?.process.stops);
    Assert.isTrue(this.told.every(t => t.endsWith("failed: The speech process ended before it answered.")));
  }

  @TestMethod
  public async failsWhatWaitsWhenTheProcessDoesNotStartOrEndsByItself(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);
    const starts = context.startProcess;
    context.startProcess = () => Promise.reject(new Error("no program"));
    const voice = this.service(context);

    voice.hear(this.hearing("a")).add("AAAA");
    await this.untilAsync(() => this.told.length === 1);
    context.startProcess = starts;
    voice.hear(this.hearing("b")).add("AAAA");
    voice.say(this.speech("c")).say("Hello.");
    await this.untilAsync(() => this.started.length === 1);
    await this.started[0]?.process.stopAsync();
    await this.untilAsync(() => this.told.length === 3);

    Assert.areEqual("a failed,b failed,c failed", this.told.map(t => t.split(":")[0]).join());
  }

  @TestMethod
  public async takesARequestAtItsLimitAndStartsNothingForALongerOne(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);
    const voice = this.service(context);
    const room = 1024 * 1024 - JSON.stringify({ type: "Hear", id: "1", sound: "" }).length;
    const dictation = voice.hear(this.hearing("a"));
    const speech = voice.say(this.speech("b"));

    Assert.throws(() => dictation.add("A".repeat(room + 1)), ArgumentException);
    Assert.throws(() => dictation.add("\n".repeat(room / 2 + 1)), ArgumentException);
    Assert.throws(() => speech.say("b".repeat(501)), ArgumentException);
    await voice.stopAsync();
    const before = `${String(context.requests.length)},${String(this.told.length)}`;
    dictation.add("A".repeat(room));
    speech.say("b".repeat(500));
    await this.untilAsync(() => this.started.length === 1);

    Assert.areEqual("0,0", before);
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

  private async advanceAsync(milliseconds: number): Promise<void> {
    this.timer.advance(milliseconds);
    await new Promise(resolve => setImmediate(resolve));
  }

  private async untilAsync(holds: () => boolean): Promise<void> {
    const end = performance.now() + 10_000;
    while (!holds()) {
      Assert.isTrue(performance.now() < end, "The speech service didn't get there in time.");
      await new Promise(resolve => setImmediate(resolve));
    }
  }

  private static heard(id: string, certain: string, possible: string, end: boolean): object {
    return { type: "Heard", id, certain, possible, end };
  }

  private static sound(id: string | undefined, index: number, end: boolean): object {
    return { type: "Sound", id, index, sound: "BBBB", end };
  }
}
