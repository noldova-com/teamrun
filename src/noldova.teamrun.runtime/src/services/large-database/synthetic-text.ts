/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LargeDatabaseResources } from "./large-database-resources.js";

export class SyntheticText {
  private state: number;

  public constructor(...seeds: readonly number[]) {
    this.state = seeds.reduce((total, t) => Math.imul(total ^ t, LargeDatabaseResources.seedMultiplier) >>> 0, LargeDatabaseResources.seedStart);
  }

  public code(lines: number, mark: string): string {
    return [LargeDatabaseResources.formatCodeHeader(mark), ...Array.from({ length: lines }, () => this.codeLine())].join("\n");
  }

  public version(lines: number, version: number, mark: string): string {
    const body = Array.from({ length: lines }, () => this.codeLine());
    for (let change = 0; change < version * LargeDatabaseResources.versionChanges; change++)
      body.splice(this.number(lines), 1, this.codeLine());
    return [LargeDatabaseResources.formatCodeHeader(mark), ...body].join("\n");
  }

  public diff(lines: number, mark: string): string {
    return [LargeDatabaseResources.formatDiffHeader(lines), ` ${LargeDatabaseResources.formatCodeHeader(mark)}`,
      ...Array.from({ length: lines - 1 }, () => `${this.pick(LargeDatabaseResources.diffSigns)}${this.codeLine()}`)].join("\n");
  }

  public output(lines: number, mark: string): string {
    return [LargeDatabaseResources.formatOutputHeader(mark), ...Array.from({ length: lines }, () => this.outputLine())].join("\n");
  }

  public prose(paragraphs: number, mark: string): string {
    return [LargeDatabaseResources.formatProseHeader(mark), ...Array.from({ length: paragraphs }, () => this.paragraph())].join("\n\n");
  }

  public paths(count: number, root: string): readonly string[] {
    return Array.from({ length: count },
      () => `${root}/${this.word()}/${this.word()}-${this.number(LargeDatabaseResources.pathNumbers)}.${this.pick(LargeDatabaseResources.extensions)}`);
  }

  private codeLine(): string {
    const indent = LargeDatabaseResources.indent.repeat(this.number(LargeDatabaseResources.indentLevels));
    const name = `${this.word()}${this.capitalized()}`;
    switch (this.number(LargeDatabaseResources.codeLineKinds)) {
      case 0:
        return `${indent}const ${name} = await this.${this.word()}.${this.word()}Async(${this.word()}, ${this.number(LargeDatabaseResources.valueNumbers)});`;
      case 1:
        return `${indent}if (${this.word()}.${this.word()} ${this.pick(LargeDatabaseResources.operators)} ${this.number(LargeDatabaseResources.valueNumbers)})`;
      case 2:
        return `${indent}return ${this.word()}.map(t => t.${this.word()}).filter(t => t.${this.word()} !== ${this.word()});`;
      case 3:
        return `${indent}${this.word()}${this.capitalized()}: ${this.pick(LargeDatabaseResources.types)};`;
      default:
        return `${indent}this.${name} = new ${this.capitalized()}${this.capitalized()}(${this.word()}, "${this.word()} ${this.word()}");`;
    }
  }

  private outputLine(): string {
    const file = `src/${this.word()}/${this.word()}-${this.word()}.test.ts`;
    switch (this.number(LargeDatabaseResources.outputLineKinds)) {
      case 0:
        return `PASS ${file} (${this.number(LargeDatabaseResources.millisecondNumbers)} ms)`;
      case 1:
        return `  ✓ ${this.sentence()} (${this.number(LargeDatabaseResources.millisecondNumbers)} ms)`;
      default:
        return `[${this.number(LargeDatabaseResources.lineNumbers)}/${LargeDatabaseResources.lineNumbers}] ${this.word()} ${file}`;
    }
  }

  private paragraph(): string {
    return Array.from({ length: 2 + this.number(LargeDatabaseResources.sentenceNumbers) }, () => this.sentence()).join(" ");
  }

  private sentence(): string {
    const words = Array.from({ length: 5 + this.number(LargeDatabaseResources.wordNumbers) }, () => this.word()).join(" ");
    return `${words.charAt(0).toUpperCase()}${words.slice(1)}.`;
  }

  private capitalized(): string {
    const word = this.word();
    return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
  }

  private word(): string {
    return this.pick(LargeDatabaseResources.words);
  }

  private pick(choices: readonly string[]): string {
    const index = this.number(choices.length);
    return choices.slice(index, index + 1).join(String.empty);
  }

  private number(limit: number): number {
    this.state = (this.state + LargeDatabaseResources.seedIncrement) >>> 0;
    let value = Math.imul(this.state ^ (this.state >>> 15), this.state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) % limit;
  }
}
