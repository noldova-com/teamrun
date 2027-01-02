/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class VoiceResources {
  public static readonly isOn: boolean = false;
  public static readonly folder: string = "voice";
  public static readonly requestMost: number = 1024 * 1024;
  public static readonly textMost: number = 500;
  public static readonly answerMilliseconds: number = 60_000;
  public static readonly answerUnexpected: string = "The speech process gave an answer that doesn't fit what it was asked.";
  public static readonly requestFailed: string = "The speech process couldn't do it.";
  public static readonly engineEnded: string = "The speech process ended before it answered.";
  public static readonly hearStep: number = 11_200;
  public static readonly pieceLength: number = 128_000;
  public static readonly pieceLeast: number = 64_000;
  public static readonly pieceMost: number = 320_000;
  public static readonly loudnessStep: number = 800;
  public static readonly pauseSteps: number = 8;
  public static readonly quietLoudness: number = 0.004;
  public static readonly quietShare: number = 0.08;
  public static readonly sayRate: number = 24_000;
  public static readonly sayQuiet: number = 0.004;
  public static readonly sayQuietSamples: number = 960;
  public static readonly sayFadeSamples: number = 192;
  public static readonly level: number = 0.08;
  public static readonly levelMost: number = 4;
  public static readonly levelStep: number = 1_200;
  public static readonly levelShare: number = 0.056;
  public static readonly levelRumble: number = 0.974;
  public static readonly levelAhead: number = 28_800;
  public static readonly levelStart: number = 0.88;
  public static readonly levelUsual: number = 2.1;
  public static readonly levelTurn: number = 1.12;
  public static readonly levelKnee: number = 0.8;
  public static readonly sampleBytes: number = 2;
  public static readonly loudest: number = 32_768;
  public static readonly soundEncoding: BufferEncoding = "base64";
  public static readonly wordSeparator: string = " ";
  public static readonly spacePattern: RegExp = /\s+/u;
  public static readonly librarySegments: readonly string[] = ["engine", "node_modules", "sherpa-onnx-node"];
  public static readonly hearFolder: string = "hear";
  public static readonly sayFolder: string = "say";
  public static readonly soundFile: string = "voice.wav";
  public static readonly hearFiles: readonly string[] = ["encoder.int8.onnx", "decoder.int8.onnx", "joiner.int8.onnx", "tokens.txt"];
  public static readonly sayFiles: readonly string[] = ["lm_flow.int8.onnx", "lm_main.int8.onnx", "encoder.onnx", "decoder.int8.onnx", "text_conditioner.onnx",
    "vocab.json", "token_scores.json"];
  public static readonly engineFile: string = "run-voice-engine.js";
  public static readonly boxedPlatform: NodeJS.Platform = "darwin";
  public static readonly boxProgram: string = "/usr/bin/sandbox-exec";
  public static readonly boxArguments: readonly string[] = ["-p", "(version 1)(allow default)(deny network*)(deny lsopen)"];
  public static readonly lineEvent: string = "line";
  public static readonly dataEvent: string = "data";
  public static readonly lineEnd: string = "\n";
  public static readonly answerMost: number = 4 * 1024 * 1024;
  public static readonly closeEvent: string = "close";
  public static readonly errorEvent: string = "error";
  public static readonly idleMilliseconds: number = 300_000;
  public static readonly threads: number = 2;
  public static readonly hearRate: number = 16_000;
  public static readonly hearFeatures: number = 80;
  public static readonly saySteps: number = 5;
  public static readonly referenceSeconds: number = 12;
  public static readonly sayFreedom: number = 0.3;
  public static readonly sayFramesAfterEnd: number = 2;
  public static readonly sayFewWords: number = 5;
  public static readonly sayRoom: string = " ".repeat(8);
  public static readonly sayLetterSamples: number = 1_080;
  public static readonly levelSpare: number = 300;
  public static readonly sentenceGap: number = 3_600;
  public static readonly sayTries: number = 3;
  public static readonly frameSamples: number = 1_920;
  public static readonly leastFrames: number = 13;
  public static readonly letterFrames: number = 1;
  public static readonly digitFrames: number = 4;
  public static readonly digitPattern: RegExp = /\d/gu;
  public static readonly typeKey: string = "type";
  public static readonly idKey: string = "id";
  public static readonly indexKey: string = "index";
  public static readonly textKey: string = "text";
  public static readonly soundKey: string = "sound";
  public static readonly certainKey: string = "certain";
  public static readonly possibleKey: string = "possible";
  public static readonly endKey: string = "end";
  public static readonly milliseconds: number = 1_000;
  public static readonly sayAhead: number = 9_600;

  public static formatRequestTooLong(most: number): string {
    return `A request to the speech process holds at most ${most} bytes, its line end included.`;
  }

  public static formatListenerFailed(kind: string): string {
    return `A listener of the speech process failed: ${kind}`;
  }

  public static formatTextTooLong(most: number): string {
    return `A sentence holds at most ${most} characters.`;
  }
}
