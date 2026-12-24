/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MadeUpCrash {
  public static readonly ALL: readonly MadeUpCrash[] = [new MadeUpCrash("x64", 9, 248, 152), new MadeUpCrash("ARM64", 12, 264, 256)];
  private static readonly DIRECTORY: number = 32;
  private static readonly THREADS: number = 80;
  private static readonly MODULES: number = 132;
  private static readonly EXCEPTION: number = 244;
  private static readonly SYSTEM: number = 412;
  private static readonly CONTEXT: number = 416;
  private static readonly STACK: number = 700;
  private static readonly TITLE: number = 740;
  private static readonly SIZE: number = 780;
  private static readonly THREAD: number = 5;
  private static readonly BASE: bigint = 0x10000n;
  private static readonly MEMORY: bigint = 0x500000n;

  public readonly name: string;
  private readonly system: number;
  private readonly instruction: number;
  private readonly stackPointer: number;

  public constructor(name: string, system: number, instruction: number, stackPointer: number) {
    this.name = name;
    this.system = system;
    this.instruction = instruction;
    this.stackPointer = stackPointer;
  }

  public write(usedFrom: bigint): Buffer {
    const file = Buffer.alloc(MadeUpCrash.SIZE);
    file.write("MDMP", 0, "latin1");
    file.writeUInt32LE(4, 8);
    file.writeUInt32LE(MadeUpCrash.DIRECTORY, 12);
    this.writeStream(file, 0, 3, MadeUpCrash.THREADS);
    this.writeStream(file, 1, 4, MadeUpCrash.MODULES);
    this.writeStream(file, 2, 6, MadeUpCrash.EXCEPTION);
    this.writeStream(file, 3, 7, MadeUpCrash.SYSTEM);
    file.writeUInt32LE(1, MadeUpCrash.THREADS);
    file.writeUInt32LE(MadeUpCrash.THREAD, MadeUpCrash.THREADS + 4);
    file.writeBigUInt64LE(MadeUpCrash.MEMORY, MadeUpCrash.THREADS + 28);
    file.writeUInt32LE(32, MadeUpCrash.THREADS + 36);
    file.writeUInt32LE(MadeUpCrash.STACK, MadeUpCrash.THREADS + 40);
    file.writeUInt32LE(1, MadeUpCrash.MODULES);
    file.writeBigUInt64LE(MadeUpCrash.BASE, MadeUpCrash.MODULES + 4);
    file.writeUInt32LE(0x1000, MadeUpCrash.MODULES + 12);
    file.writeUInt32LE(MadeUpCrash.TITLE, MadeUpCrash.MODULES + 24);
    file.writeUInt32LE(MadeUpCrash.THREAD, MadeUpCrash.EXCEPTION);
    file.writeUInt32LE(0xc0000005, MadeUpCrash.EXCEPTION + 8);
    file.writeUInt32LE(MadeUpCrash.CONTEXT, MadeUpCrash.EXCEPTION + 164);
    file.writeUInt16LE(this.system, MadeUpCrash.SYSTEM);
    file.writeBigUInt64LE(MadeUpCrash.BASE + 1n, MadeUpCrash.CONTEXT + this.instruction);
    file.writeBigUInt64LE(MadeUpCrash.MEMORY + usedFrom, MadeUpCrash.CONTEXT + this.stackPointer);
    [2n, 3n, 4n, 5n].forEach((place, index) => file.writeBigUInt64LE(MadeUpCrash.BASE + place, MadeUpCrash.STACK + index * 8));
    file.writeUInt32LE(14, MadeUpCrash.TITLE);
    file.write("app.exe", MadeUpCrash.TITLE + 4, "utf16le");
    return file;
  }

  private writeStream(file: Buffer, index: number, type: number, at: number): void {
    file.writeUInt32LE(type, MadeUpCrash.DIRECTORY + index * 12);
    file.writeUInt32LE(at, MadeUpCrash.DIRECTORY + index * 12 + 8);
  }
}
