/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

@TestClass
export class VoiceNetworkTests {
  private static readonly ALLOWED: ReadonlySet<string> = new Set(["node:fs", "node:module", "node:path", "node:readline", "@noldova/context.core", "@noldova/context.json"]);
  private static readonly LOADS: RegExp = /(?:\bfrom|\bimport)\s*\(?\s*"([^"]+)"/gu;
  private static readonly NETWORK: RegExp = /\b(?:fetch|WebSocket|EventSource|XMLHttpRequest|getBuiltinModule)\b/u;
  private static readonly UNREADABLE: RegExp = /\bimport\s*\(\s*[^"\s]|\beval\s*\(|\bnew Function\b|\bprocess\.binding\b|\brequire\s*\(/u;
  private static readonly REQUIRE: RegExp = /\bcreateRequire\(/gu;

  @TestMethod
  public theSpeechProcessesOwnFilesLoadNothingForTheNetwork(): void {
    const loaded = VoiceNetworkTests.load("../services/voice/run-voice-engine.js");

    Assert.isTrue([...loaded.files].some(t => t.endsWith("/sherpa-speech.js")) && [...loaded.files].some(t => t.endsWith("/voice-resources.js")));
    Assert.areEqual("", [...loaded.packages].filter(t => !VoiceNetworkTests.ALLOWED.has(t)).join());
    Assert.areEqual("", [...loaded.files].filter(t => VoiceNetworkTests.NETWORK.test(VoiceNetworkTests.read(t))).join());
    Assert.areEqual("", [...loaded.files].filter(t => VoiceNetworkTests.UNREADABLE.test(VoiceNetworkTests.read(t))).join());
    Assert.areEqual(1, [...loaded.files].flatMap(t => VoiceNetworkTests.read(t).match(VoiceNetworkTests.REQUIRE) ?? []).length);
  }

  @TestMethod
  public findsTheNetworkInTheRuntimesOtherFiles(): void {
    const loaded = VoiceNetworkTests.load("./index.js");

    Assert.isTrue([...loaded.packages].some(t => t === "node:http"));
  }

  private static load(entry: string): { readonly files: ReadonlySet<string>; readonly packages: ReadonlySet<string> } {
    const files = new Set([new URL(entry, import.meta.resolve("@noldova/teamrun.runtime")).href]);
    const packages = new Set<string>();
    for (const file of files)
      for (const [, name = ""] of VoiceNetworkTests.read(file).matchAll(VoiceNetworkTests.LOADS))
        if (name.startsWith("."))
          files.add(new URL(name, file).href);
        else
          packages.add(name);
    return { files, packages };
  }

  private static read(file: string): string {
    return readFileSync(new URL(file), "utf8");
  }
}
