/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Writable } from "node:stream";

import type { IClaudeKeyPrinterHost } from "@noldova/teamrun.providers";

export class RecordingKeyPrinterHost implements IClaudeKeyPrinterHost {
  public readonly chunks: string[] = [];
  public readonly codes: number[] = [];
  public readonly stdout: Writable = new Writable({
    write: (chunk: Buffer, _encoding, done) => {
      this.chunks.push(chunk.toString());
      done();
    }
  });

  public exit(code: number): void {
    this.codes.push(code);
  }
}
