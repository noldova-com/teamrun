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
import type { IModuleDatabase } from "@noldova/desktop.runtime";
import { ProviderKindRegistry } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { type IHearingListener, type ISpeechListener, RuntimePart, VoiceFolder, VoiceService } from "@noldova/teamrun.runtime";

import { CheckpointsModule } from "../../fixtures/checkpoints-module.fixture.js";
import { FakeOwnedProcess } from "../../fixtures/fake-owned-process.fixture.js";
import { GivenRegistries } from "../../fixtures/given-registries.fixture.js";
import { MemoryModuleDatabase } from "../../fixtures/memory-module-database.fixture.js";
import { PowerCutDatabase } from "../../fixtures/power-cut-database.fixture.js";
import { RecordingPartContext } from "../../fixtures/recording-part-context.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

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
    await on?.closeAsync();

    Assert.isNull(usual);
    Assert.areEqual(join("/module", "voice"), context.requests[0]?.arguments.at(-1));
  }

  @TestMethod
  public async endsItsProcessWithTheRuntimesPart(): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = await PowerCutDatabase.openAsync(directory.path);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = this.context(database, directory.path, checkpoints.services);
    const made: VoiceService[] = [];
    const part = new RuntimePart(new GivenRegistries(new ProviderKindRegistry()), "1.2.3", undefined, undefined, this.timer, undefined, t => {
      const voice = new VoiceService(t, new VoiceFolder("/voice"), this.timer);
      made.push(voice);
      return voice;
    });
    await part.activateAsync(context);
    const voice = made[0];
    Assert.isInstanceOf(voice, VoiceService);
    const before = voice.hear(this.hearing("before"));
    voice.hear({ heard: () => undefined, failed: t => {
      this.told.push(`a failed: ${t}`);
      before.add("AAAA");
      const again = voice.say(this.speech("again"));
      again.say("Hello.");
      again.end();
      voice.say(this.speech("ended")).end();
      voice.hear(this.hearing("heard")).end();
    } }).add("AAAA");
    await this.untilAsync(() => this.started.length === 1);

    await part.deactivateAsync();
    await this.advanceAsync(60_000);

    Assert.areEqual("1,1", [this.started.length, this.started[0]?.process.stops].join());
    Assert.areEqual("a failed: The speech process ended before it answered.", this.told.join());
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
    await voice.closeAsync();

    Assert.areEqual("a one+two false;a one two+ true;b 0 BBA=;b 0 BBA=;b ended", this.told.join(";"));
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

    Assert.areEqual("a failed: The speech process couldn't do it.;b failed: The speech process couldn't do it.;c 0 BBA=", this.told.join(";"));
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

    Assert.areEqual("heard failed: The speech process couldn't do it.;again new+ false;second 0 BBA=;second ended", this.told.join(";"));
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
  @TestData({ type: "Sound", id: "2", index: 1, sound: "BBA=", end: false })
  @TestData({ type: "Sound", id: "3", index: 0, sound: "BBA=", end: false })
  @TestData({ type: "Sound", id: "2", index: 0, sound: "", end: false })
  @TestData({ type: "Sound", id: "2", index: 0, sound: "AA==", end: false })
  @TestData({ type: "Sound", id: "2", index: 0, sound: "BBA", end: false })
  @TestData({ type: "Failed", id: "3" })
  @TestData({ type: "Failed", id: "5" })
  @TestData({ type: "Said", id: "04" })
  @TestData({ type: "Said", id: "5" })
  @TestData({ type: "Said", id: "6" })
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
    const gone = voice.say(this.speech("gone"));
    gone.say("Hello.");
    gone.stop();
    voice.say(this.speech("unused"));
    await this.untilAsync(() => this.started.length === 1);

    this.answer(0, VoiceServiceTests.sound(gone.id, 0, true), answer);
    await this.untilAsync(() => this.told.length === 3);

    Assert.areEqual(1, this.started[0]?.process.stops);
    Assert.isTrue(this.told.every(t => t.endsWith("failed: The speech process ended before it answered.")));
  }

  @TestMethod
  @TestData(true, false)
  @TestData(true, true)
  @TestData(false, true)
  public async stopsAfterAFailureOfASpeechWithoutAnUnansweredSentence(says: boolean, ends: boolean): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    const speech = voice.say(this.speech("a"));
    if (says)
      speech.say("Hello.");
    if (ends)
      speech.end();
    voice.say(this.speech("b")).say("Hello.");
    await this.untilAsync(() => this.started.length === 1);

    this.answer(0, ...says ? [VoiceServiceTests.sound(speech.id, 0, true)] : [], { type: "Failed", id: speech.id });
    await this.untilAsync(() => this.told.length === (says ? 3 : 2));
    voice.hear(this.hearing("next")).add("AAAA");
    await this.untilAsync(() => this.started.length === 2);

    const reason = "failed: The speech process ended before it answered.";
    Assert.areEqual(`${says ? "a 0 BBA=;" : ""}a ${reason};b ${reason}`, this.told.join(";"));
    Assert.areEqual(1, this.started[0]?.process.stops);
  }

  @TestMethod
  @TestData("ended")
  @TestData("completed")
  @TestData("failed")
  @TestData("stopped")
  public async ignoresALateSentenceThatIsTooLong(state: string): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    const speech = voice.say(this.speech("a"));
    speech.say("Hello.");
    speech.end();
    await this.untilAsync(() => this.started.length === 1);
    if (state === "completed")
      this.answer(0, VoiceServiceTests.sound(speech.id, 0, true), { type: "Said", id: speech.id });
    if (state === "failed")
      this.answer(0, { type: "Failed", id: speech.id });
    if (state === "stopped")
      speech.stop();
    const told = state === "completed" ? 2 : state === "failed" ? 1 : 0;
    await this.untilAsync(() => this.told.length === told);

    speech.say("b".repeat(501));
    await this.advanceAsync(0);

    Assert.areEqual(state === "failed" || state === "stopped" ? "Say 1,SayEnd 1,SayStop 1" : "Say 1,SayEnd 1", this.sent(0));
    Assert.areEqual(`${String(told)},1`, [this.told.length, this.started.length].join());
  }

  @TestMethod
  public async tellsEveryFailureAndEndsEveryWaitThoughAListenerThrowsAndAsksAgain(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);
    const voice = this.service(context);
    const fresh = voice.hear(this.hearing("fresh"));
    const first = voice.hear({ heard: () => undefined, failed: () => {
      second.add("AAAA");
      fresh.add("AAAA");
      throw new Error("a secret sentence");
    } });
    const second = voice.hear(this.hearing("second"));
    first.add("AAAA");
    second.add("AAAA");
    second.end();
    await this.untilAsync(() => this.started.length === 1);
    await this.advanceAsync(30_000);

    await this.started[0]?.process.stopAsync();
    await this.untilAsync(() => this.told.length === 1 && this.started.length === 2);
    await this.advanceAsync(30_000);
    this.answer(1, VoiceServiceTests.heard(fresh.id, "one", "", false));
    await this.untilAsync(() => this.told.length === 2);

    Assert.areEqual("second failed: The speech process ended before it answered.;fresh one+ false", this.told.join(";"));
    Assert.areEqual(0, this.started[1]?.process.stops);
    Assert.areEqual(`Hear ${fresh.id}`, this.sent(1));
    Assert.areEqual("A listener of the speech process failed.", context.lines.join());
  }

  @TestMethod
  public async keepsTheProcessWhenAListenerOfWordsOrSoundThrows(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const context = this.context(database);
    const voice = this.service(context);
    const fail = (): never => {
      throw new Error("a secret sentence");
    };
    const dictation = voice.hear({ heard: fail, failed: fail });
    const speech = voice.say({ said: fail, ended: fail, failed: fail });
    dictation.add("AAAA");
    speech.say("Hello.");
    speech.end();
    await this.untilAsync(() => this.started.length === 1);

    this.answer(0, VoiceServiceTests.heard(dictation.id, "one", "", false), VoiceServiceTests.sound(speech.id, 0, true), { type: "Said", id: speech.id });
    await this.untilAsync(() => context.lines.length === 3);

    Assert.areEqual(0, this.started[0]?.process.stops);
  }

  @TestMethod
  public async failsEachOnceWhenTheInputThrowsAndStartsAnotherForTheNext(): Promise<void> {
    using database = new MemoryModuleDatabase();
    const voice = this.service(this.context(database));
    const a = voice.hear(this.hearing("a"));
    a.add("AAAA");
    await this.untilAsync(() => this.started.length === 1);
    const input = this.started[0]?.process.input;
    Assert.isInstanceOf(input, PassThrough);
    input.write = () => {
      throw new Error("no room");
    };

    voice.say(this.speech("b")).say("Hello.");
    await this.untilAsync(() => this.told.length === 2);
    const next = voice.hear(this.hearing("next"));
    next.add("AAAA");
    await this.untilAsync(() => this.started.length === 2);
    await this.advanceAsync(0);

    Assert.areEqual("a failed,b failed", this.told.map(t => t.split(":")[0]).join());
    Assert.areEqual(1, this.started[0]?.process.stops);
    Assert.areEqual(`Hear ${next.id}`, this.sent(1));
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
    const room = 1024 * 1024 - 1 - JSON.stringify({ type: "Hear", id: "1", sound: "" }).length;
    const dictation = voice.hear(this.hearing("a"));
    const speech = voice.say(this.speech("b"));

    Assert.throws(() => dictation.add("A".repeat(room + 1)), ArgumentException);
    Assert.throws(() => dictation.add("\n".repeat(Math.floor(room / 2) + 1)), ArgumentException);
    Assert.throws(() => speech.say("b".repeat(501)), ArgumentException);
    await this.advanceAsync(0);
    const before = `${String(context.requests.length)},${String(this.told.length)}`;
    dictation.add("A".repeat(room));
    speech.say("b".repeat(500));
    await this.untilAsync(() => this.started.length === 1);

    Assert.areEqual("0,0", before);
  }

  private context(database: IModuleDatabase, folder: string = "/module", services?: ReadonlyMap<string, object>): RecordingPartContext {
    const context = new RecordingPartContext(folder, database, "/work", services);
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
    return { type: "Sound", id, index, sound: "BBA=", end };
  }
}
