/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Dictation } from "@noldova/teamrun.runtime";

@TestClass
export class DictationTests {
  @TestMethod
  public async makesAWordCertainOnceTwoReadingsAgreeAndEveryWordAtTheEnd(): Promise<void> {
    const readings = ["send the", "send the letter", " send the letters now "];
    const dictation = new Dictation(() => Promise.resolve(readings.shift() ?? ""));
    const due = [dictation.isDue];
    dictation.add(DictationTests.sound(12_000));
    due.push(dictation.isDue);
    const told = [await dictation.understandAsync(false)];
    due.push(dictation.isDue);
    dictation.add(DictationTests.sound(12_000));
    told.push(await dictation.understandAsync(false), await dictation.understandAsync(true));

    Assert.areEqual("false,true,false", due.join());
    Assert.areEqual("|send the;send the|letter;send the letters now|", told.map(t => `${t.certain}|${t.possible}`).join(";"));
  }

  @TestMethod
  public async replacesWordsTwoReadingsAgreedOnWhenALaterOneReadsThemDifferently(): Promise<void> {
    const readings = ["send the", "send the letter", "save the letter"];
    const dictation = new Dictation(() => Promise.resolve(readings.shift() ?? ""));
    dictation.add(DictationTests.sound(12_000));

    const told = [await dictation.understandAsync(false), await dictation.understandAsync(false), await dictation.understandAsync(true)];

    Assert.areEqual(";send the;save the letter", told.map(t => t.certain).join(";"));
  }

  @TestMethod
  public async keepsTheLastWordOpenWhenTwoReadingsAreTheSame(): Promise<void> {
    const dictation = new Dictation(() => Promise.resolve("send the letter"));
    dictation.add(DictationTests.sound(12_000));

    const told = [await dictation.understandAsync(false), await dictation.understandAsync(false)];

    Assert.areEqual("|send the letter;send the|letter", told.map(t => `${t.certain}|${t.possible}`).join(";"));
  }

  @TestMethod
  public async settlesTheWordsBeforeAPauseAndReadsOnlyTheRestAgain(): Promise<void> {
    const lengths: number[] = [];
    const dictation = new Dictation(t => Promise.resolve(`words${lengths.push(t.length)}`));
    dictation.add(DictationTests.sound(128_000, 80_000, 88_000, 0));

    const told = await dictation.understandAsync(false);

    Assert.areEqual("84000,44000", lengths.join());
    Assert.areEqual("words1|words2", `${told.certain}|${told.possible}`);
  }

  @TestMethod
  public async cutsLongSpeechWithoutAPauseAtItsQuietestPlace(): Promise<void> {
    const lengths: number[] = [];
    const dictation = new Dictation(t => Promise.resolve(String(lengths.push(t.length))));
    dictation.add(DictationTests.sound(320_000, 240_000, 240_800, 0.3));

    await dictation.understandAsync(false);

    Assert.areEqual("240000,80000", lengths.join());
  }

  @TestMethod
  public async endsWithNoWordsWhenNoSoundCame(): Promise<void> {
    const told = await new Dictation(() => Promise.reject(new Error("Nothing to read."))).understandAsync(true);

    Assert.areEqual("|", `${told.certain}|${told.possible}`);
  }

  private static sound(length: number, from: number = 0, to: number = 0, loudness: number = 0): Float32Array {
    return new Float32Array(length).fill(0.5).fill(loudness, from, to);
  }
}
