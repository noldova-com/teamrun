/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";

import { CrashModule } from "./crash-module.ts";

export class CrashDump {
  private static readonly EXTENSION: string = ".dmp";
  private static readonly SIGNATURE: string = "MDMP";
  private static readonly THREADS: number = 3;
  private static readonly MODULES: number = 4;
  private static readonly EXCEPTION: number = 6;
  private static readonly SYSTEM: number = 7;
  private static readonly X64: number = 9;
  private static readonly X64_INSTRUCTION: number = 248;
  private static readonly ARM64_INSTRUCTION: number = 264;
  private static readonly X64_STACK: number = 152;
  private static readonly ARM64_STACK: number = 256;
  private static readonly STREAM_SIZE: number = 12;
  private static readonly THREAD_SIZE: number = 48;
  private static readonly MODULE_SIZE: number = 108;
  private static readonly POINTER_SIZE: number = 8;
  private static readonly MOST_PARAMETERS: number = 15;
  private static readonly MOST_PLACES: number = 120;
  private static readonly PLACES: string = "places in modules on the crashed thread's stack, newest first, which hold its calls and leftovers of earlier ones:";
  private static readonly PLACES_FROM_START: string =
    "places in modules on the crashed thread's stack from its start, since its stack pointer lies outside it, so all of them may be leftovers of earlier calls:";

  private readonly bytes: Buffer;

  public constructor(bytes: Buffer) {
    this.bytes = bytes;
  }

  public static describeAll(folder: string): readonly string[] {
    if (!existsSync(folder))
      return [];
    return readdirSync(folder, { recursive: true, encoding: "utf8" }).filter(t => t.endsWith(CrashDump.EXTENSION)).sort().map(t => CrashDump.describeFile(path.join(folder, t)));
  }

  private static describeFile(file: string): string {
    try {
      return new CrashDump(readFileSync(file)).describe();
    }
    catch (error) {
      return `a crash file that couldn't be read: ${CrashDump.nameOf(error)}`;
    }
  }

  private static nameOf(error: unknown): string {
    if (!(error instanceof Error))
      return "unknown";
    return "code" in error ? String(error.code) : error.name;
  }

  public describe(): string {
    if (this.bytes.toString("latin1", 0, 4) !== CrashDump.SIGNATURE)
      return "a crash file that isn't a minidump";
    const modules = this.readModules();
    const at = this.findStream(CrashDump.EXCEPTION);
    if (Object.isNull(at))
      return "a crash file without an exception";
    const thread = this.bytes.readUInt32LE(at);
    const code = this.bytes.readUInt32LE(at + 8);
    const address = this.bytes.readBigUInt64LE(at + 24);
    const count = Math.min(this.bytes.readUInt32LE(at + 32), CrashDump.MOST_PARAMETERS);
    const parameters = Array.from({ length: count }, (_, index) => `0x${this.bytes.readBigUInt64LE(at + 40 + index * CrashDump.POINTER_SIZE).toString(16)}`);
    const context = this.bytes.readUInt32LE(at + 164);
    const isX64 = this.isX64();
    const instruction = this.bytes.readBigUInt64LE(context + (isX64 ? CrashDump.X64_INSTRUCTION : CrashDump.ARM64_INSTRUCTION));
    const stack = this.bytes.readBigUInt64LE(context + (isX64 ? CrashDump.X64_STACK : CrashDump.ARM64_STACK));
    const place = modules.find(t => t.contains(instruction))?.placeOf(instruction) ?? `0x${instruction.toString(16)}, in no module`;
    return [`code 0x${code.toString(16)} at ${place}`, `address: 0x${address.toString(16)}`, `parameters: ${parameters.join(", ") || "none"}`,
      ...this.describePlaces(thread, stack, modules)].join("\n");
  }

  private findStream(type: number): number | null {
    const directory = this.bytes.readUInt32LE(12);
    for (let index = 0; index < this.bytes.readUInt32LE(8); index++) {
      const entry = directory + index * CrashDump.STREAM_SIZE;
      if (this.bytes.readUInt32LE(entry) === type)
        return this.bytes.readUInt32LE(entry + 8);
    }
    return null;
  }

  private isX64(): boolean {
    const system = this.findStream(CrashDump.SYSTEM);
    return !Object.isNull(system) && this.bytes.readUInt16LE(system) === CrashDump.X64;
  }

  private readModules(): readonly CrashModule[] {
    const at = this.findStream(CrashDump.MODULES);
    if (Object.isNull(at))
      return [];
    return Array.from({ length: this.bytes.readUInt32LE(at) }, (_, index) => {
      const entry = at + 4 + index * CrashDump.MODULE_SIZE;
      const name = this.bytes.readUInt32LE(entry + 20);
      const file = this.bytes.toString("utf16le", name + 4, name + 4 + this.bytes.readUInt32LE(name));
      return new CrashModule(path.win32.basename(file), this.bytes.readBigUInt64LE(entry), BigInt(this.bytes.readUInt32LE(entry + 8)));
    });
  }

  private describePlaces(thread: number, stack: bigint, modules: readonly CrashModule[]): readonly string[] {
    const at = this.findStream(CrashDump.THREADS);
    const entry = Object.isNull(at) ? undefined : Array.from({ length: this.bytes.readUInt32LE(at) }, (_, index) => at + 4 + index * CrashDump.THREAD_SIZE)
      .find(t => this.bytes.readUInt32LE(t) === thread);
    if (Object.isUndefined(entry))
      return [CrashDump.PLACES];
    const from = this.bytes.readBigUInt64LE(entry + 24);
    const size = this.bytes.readUInt32LE(entry + 32);
    const start = this.bytes.readUInt32LE(entry + 36);
    const isInside = stack >= from && stack < from + BigInt(size);
    const places = this.readPlaces(isInside ? start + Number(stack - from) : start, start + size, modules);
    return [isInside ? CrashDump.PLACES : CrashDump.PLACES_FROM_START, ...places.map(t => `  ${t}`)];
  }

  private readPlaces(start: number, end: number, modules: readonly CrashModule[]): readonly string[] {
    const places: string[] = [];
    for (let offset = start; offset + CrashDump.POINTER_SIZE <= end && places.length < CrashDump.MOST_PLACES; offset += CrashDump.POINTER_SIZE) {
      const value = this.bytes.readBigUInt64LE(offset);
      const module = modules.find(t => t.contains(value));
      if (!Object.isUndefined(module))
        places.push(module.placeOf(value));
    }
    return places;
  }
}
