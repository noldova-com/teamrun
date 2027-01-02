/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { VoiceEngine, VoiceEngineMessage, VoiceSound } from "@noldova/teamrun.runtime";

import { BoundedWait } from "../../fixtures/bounded-wait.fixture.js";

@TestClass
export class VoiceEngineTests {
  private readonly told: string[] = [];
  private readonly waits: { readonly text: string; readonly resolve: () => void }[] = [];

  @TestMethod
  public async tellsTheWordsSoFarAndAtTheEndOfADictation(): Promise<void> {
    const readings = ["", "one two", "one two three"];
    const engine = this.engine(() => Promise.resolve(readings.shift() ?? ""));

    VoiceEngineTests.send(engine, VoiceEngineMessage.Hear, { sound: VoiceEngineTests.sound });
    await this.untilAsync("Heard a  false");
    VoiceEngineTests.send(engine, VoiceEngineMessage.HearEnd);
    await this.untilAsync("Heard a one two three true");

    Assert.areEqual(2, this.told.length);
  }

  @TestMethod
  public async tellsNoWordsAtTheEndOfADictationWithoutSound(): Promise<void> {
    const engine = this.engine(() => Promise.resolve("never"));

    VoiceEngineTests.send(engine, VoiceEngineMessage.HearEnd);
    await this.untilAsync("Heard a  true");

    Assert.areEqual(1, this.told.length);
  }

  @TestMethod
  public async hearsADictationThoughTheReadingThatLoadsTheModelFailed(): Promise<void> {
    const readings = [() => Promise.reject(new Error("not yet")), () => Promise.resolve("one two")];
    const engine = this.engine(() => readings.shift()?.() ?? Promise.resolve(""));

    VoiceEngineTests.send(engine, VoiceEngineMessage.Hear, { sound: VoiceEngineTests.sound });
    await this.untilAsync("Heard a  false");

    Assert.areEqual(1, this.told.length);
  }

  @TestMethod
  public async startsAgainUnderTheSameIdAfterADictationFailedWhileItWasEnding(): Promise<void> {
    const reading = Promise.withResolvers<string>();
    const readings = [Promise.resolve(""), reading.promise, Promise.resolve("again")];
    const engine = this.engine(() => readings.shift() ?? Promise.resolve(""));

    VoiceEngineTests.send(engine, VoiceEngineMessage.Hear, { sound: VoiceEngineTests.sound });
    VoiceEngineTests.send(engine, VoiceEngineMessage.HearEnd);
    reading.reject(new Error("The model stopped."));
    await this.untilAsync("Failed a");
    VoiceEngineTests.send(engine, VoiceEngineMessage.Hear, { sound: VoiceEngineTests.sound });
    await this.untilAsync("Heard a  false");

    Assert.areEqual(2, this.told.length);
  }

  @TestMethod
  public async saysSentencesInOrderAndTellsTheirEnd(): Promise<void> {
    const engine = this.engine(() => Promise.resolve(""), (text, _goesOn, canWait, onSound) => {
      onSound(new Float32Array(24_000));
      this.tell(`said ${text} ${String(canWait())}`);
      return Promise.resolve();
    });

    VoiceEngineTests.send(engine, VoiceEngineMessage.Say, { index: 0, text: "One." });
    VoiceEngineTests.send(engine, VoiceEngineMessage.Say, { index: 1, text: "Two." });
    VoiceEngineTests.send(engine, VoiceEngineMessage.SayEnd);
    await this.untilAsync("Said a");

    Assert.areEqual("Sound a 0 24000;said One. true;Sound a 0 3600 end;Sound a 1 24000;said Two. true;Sound a 1 3600 end;Said a", this.told.join(";"));
  }

  @TestMethod
  public async dropsTheSentencesOfAStoppedTextAndSaysANewOneUnderTheSameId(): Promise<void> {
    const held = Promise.withResolvers<void>();
    const engine = this.engine(() => Promise.resolve(""), async (text, goesOn) => {
      if (text === "One.") {
        this.tell("begun");
        await held.promise;
      }
      this.tell(`said ${text} ${String(goesOn())}`);
    });

    VoiceEngineTests.send(engine, VoiceEngineMessage.Say, { index: 0, text: "One." });
    VoiceEngineTests.send(engine, VoiceEngineMessage.Say, { index: 1, text: "Two." });
    VoiceEngineTests.send(engine, VoiceEngineMessage.SayEnd);
    await this.untilAsync("begun");
    VoiceEngineTests.send(engine, VoiceEngineMessage.SayStop);
    held.resolve();
    VoiceEngineTests.send(engine, VoiceEngineMessage.Say, { index: 0, text: "Three." });
    VoiceEngineTests.send(engine, VoiceEngineMessage.SayEnd);
    await this.untilAsync("Said a");

    Assert.areEqual("begun;said One. false;said Three. true;Sound a 0 3600 end;Said a", this.told.join(";"));
  }

  @TestMethod
  public async tellsThatASentenceFailedAndSaysTheNextOne(): Promise<void> {
    const engine = this.engine(() => Promise.resolve(""), text => text === "One." ? VoiceEngineTests.refuseAsync() : Promise.resolve());

    VoiceEngineTests.send(engine, VoiceEngineMessage.Say, { index: 0, text: "One." });
    VoiceEngineTests.send(engine, VoiceEngineMessage.Say, { index: 1, text: "Two." });
    await this.untilAsync("Sound a 1 3600 end");

    Assert.areEqual("Failed a;Sound a 1 3600 end", this.told.join(";"));
  }

  private static readonly sound: string = VoiceSound.fromSamples(new Float32Array(12_000).fill(0.5));

  private engine(hearAsync: () => Promise<string>, sayAsync: (text: string, goesOn: () => boolean, canWait: () => boolean,
    onSound: (sound: Float32Array) => void) => Promise<void> = () => Promise.resolve()): VoiceEngine {
    return new VoiceEngine({ hearAsync }, { sayAsync }, t => this.tell(VoiceEngineTests.shown(JsonReader.fromValue(t))));
  }

  private tell(text: string): void {
    this.told.push(text);
    this.waits.filter(t => t.text === text).forEach(t => t.resolve());
  }

  private async untilAsync(text: string): Promise<void> {
    if (this.told.includes(text))
      return;
    const wait = Promise.withResolvers<void>();
    this.waits.push({ text, resolve: wait.resolve });
    await BoundedWait.endAsync(wait.promise);
  }

  private static send(engine: VoiceEngine, type: VoiceEngineMessage, fields: JsonObject = {}): void {
    engine.take(JsonReader.fromValue({ type, id: "a", ...fields }));
  }

  private static async refuseAsync(): Promise<void> {
    await Promise.reject(new Error("no voice"));
  }

  private static shown(message: JsonReader): string {
    const start = `${message.readString("type")} ${message.readString("id")}`;
    switch (message.readString("type")) {
      case "Heard": return `${start} ${message.readString("certain")} ${String(message.readBoolean("end"))}`;
      case "Sound": return `${start} ${String(message.readInteger("index"))} ${String(VoiceSound.toSamples(message.readString("sound")).length)}${message.readBoolean("end") ? " end" : ""}`;
      default: return start;
    }
  }
}
