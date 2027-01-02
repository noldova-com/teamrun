/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

export class SpeechLibrary {
  private static readonly USAGE: string = "Usage: node scripts/speech-library.ts <folder of the unpacked library>\n";
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly NATIVE_FILE: RegExp = /\.(?:node|so|dll|dylib)(?:\.|$)/iu;
  private static readonly NAMES: readonly string[] = ["socket", "connect", "getaddrinfo", "gethostbyname", "sendto", "recvfrom", "ws2_32.dll", "winhttp.dll", "wininet.dll",
    "wsastartup", "internetopena", "curl_easy_init", "cfsocketcreate", "nw_connection_create"];

  private readonly output: Writable;

  public constructor(output: Writable) {
    this.output = output;
  }

  public async runAsync(args: readonly string[]): Promise<number> {
    const [folder, ...rest] = args;
    if (folder === undefined || rest.length > 0) {
      this.output.write(SpeechLibrary.USAGE);
      return SpeechLibrary.USAGE_EXIT_CODE;
    }

    const files = (await readdir(folder, { recursive: true })).filter(t => SpeechLibrary.NATIVE_FILE.test(path.basename(t))).sort();
    let found = 0;
    for (const file of files) {
      const names = SpeechLibrary.namesIn(await readFile(path.join(folder, file)));
      found += names.length;
      this.output.write(`${file}: ${names.length > 0 ? names.join(", ") : "none"}\n`);
    }
    this.output.write(`Looked for the names of network functions in ${files.length} native files and found ${found}.\n`);
    return files.length > 0 && found === 0 ? 0 : 1;
  }

  private static namesIn(content: Buffer): readonly string[] {
    const text = content.toString("latin1").toLowerCase();
    return SpeechLibrary.NAMES.filter(t => text.includes(`\0${t}\0`) || text.includes(`\0_${t}\0`));
  }
}

if (import.meta.main)
  process.exitCode = await new SpeechLibrary(process.stdout).runAsync(process.argv.slice(2));
