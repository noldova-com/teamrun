/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import {
  DetailKind, FileChangeReader, FileChangeSummary, FileEdit, type FileTrail, Message, MessageAuthor, MessageDetail, MessageStatus
} from "@noldova/teamrun.protocol";

type Row = FileEdit | FileChangeSummary;

@TestClass
export class FileFollowerTests {
  private static readonly paths: readonly string[] = ["a", "b", "c"];
  private static readonly stepCount: number = 4;
  private static readonly shownCount: number = 12;

  private readonly reader: FileChangeReader = new FileChangeReader();
  private readonly edits: Map<string, readonly FileEdit[]> = new Map();
  private readonly counts: Map<string, readonly FileChangeSummary[]> = new Map();
  private readonly lines: Map<string, string> = new Map();
  private readonly differences: string[] = [];

  @TestMethod
  public showsTheSameFilesHoweverTheStepsOfAReplyAreSplitIntoSeveral(): void {
    let count = 0;
    for (const steps of FileFollowerTests.ordersOf([], new Map())) {
      count++;
      const single = this.reader.trailsOf([this.editsOf(steps)]);
      const expected = FileFollowerTests.linesOf(single);
      const totals = FileFollowerTests.totalsOf(single);
      const halves = steps.slice(1).map((_, index) => [steps.slice(0, index + 1), steps.slice(index + 1)]);
      for (const parts of [[steps], steps.map(t => [t]), ...halves]) {
        const name = parts.map(t => t.join(", ")).join(" | ");
        const full = this.reader.trailsOf(parts.map(t => this.editsOf(t)));
        const counted = this.reader.trailsOf(parts.map(t => this.countsOf(t)));
        this.compare(expected, FileFollowerTests.linesOf(full), name);
        this.compare(totals, FileFollowerTests.totalsOf(counted), `${name}, counts`);
        const identities = full.map(t => t.past.identity);
        this.compare(String(identities.length), String(new Set(identities).size), `${name}, different identities`);
        this.compare(identities.join(), counted.map(t => t.past.identity).join(), `${name}, identities`);
      }
      this.checkIdentity(steps);
    }
    Assert.isTrue(count > 1_000);
    Assert.areEqual(String.empty, this.differences.slice(0, FileFollowerTests.shownCount).join("\n"), `${this.differences.length} differences`);
  }

  @TestMethod
  public showsAFilesLinesInTheOrderOfTheStepsHoweverTheyAreSplitIntoReplies(): void {
    let mixed = 0;
    for (const steps of FileFollowerTests.ordersOf([], new Map())) {
      const expected = this.openedOf([steps]);
      for (const lines of expected)
        this.compare(FileFollowerTests.inStepOrder(lines), lines, `${steps.join(", ")}, one reply`);
      const halves = steps.slice(1).map((_, index) => [steps.slice(0, index + 1), steps.slice(index + 1)]);
      for (const parts of [steps.map(t => [t]), ...halves]) {
        const name = parts.map(t => t.join(", ")).join(" | ");
        this.compare(expected.join("; "), this.openedOf(parts).join("; "), name);
        const trails = this.reader.trailsOf(parts.map(t => this.editsOf(t)));
        mixed += trails.filter(t => t.counted.flatMap(u => u.lines.map(v => v.text)).join() !== this.openedLinesOf(t, parts)).length;
      }
    }
    Assert.isTrue(mixed > 0);
    Assert.areEqual(String.empty, this.differences.slice(0, FileFollowerTests.shownCount).join("\n"), `${this.differences.length} differences`);
  }

  private openedOf(parts: readonly (readonly string[])[]): readonly string[] {
    return this.reader.trailsOf(parts.map(t => this.editsOf(t))).map(t => this.openedLinesOf(t, parts));
  }

  private openedLinesOf(trail: FileTrail<FileEdit>, parts: readonly (readonly string[])[]): string {
    return parts.map(part => {
      const paths = this.editsOf(part).filter(t => trail.changes.includes(t)).map(t => t.path);
      const key = [...part, ...paths].join();
      const lines = this.lines.get(key) ?? this.reader.linesOf(FileFollowerTests.message(part), paths).map(t => t.text).join();
      this.lines.set(key, lines);
      return lines;
    }).filter(t => t.length > 0).join();
  }

  private compare(expected: string | undefined, actual: string | undefined, name: string): void {
    if (expected !== actual)
      this.differences.push(`${name}: expected "${expected}", not "${actual}"`);
  }

  private checkIdentity(steps: readonly string[]): void {
    const last = steps.at(-1) ?? String.empty;
    const [from = String.empty, to] = (last.split(" ")[2] ?? String.empty).split(">");
    const earlier = steps.slice(0, -1);
    if (earlier.length === 0 || last.includes("delete") || last.includes("write"))
      return;
    const identityAt = (trails: readonly FileTrail<Row>[], path: string): string | undefined => trails.find(t => t.path === path)?.past.identity;
    const before = identityAt(this.reader.trailsOf([this.editsOf(earlier)], ["r1"]), from);
    const grown = identityAt(this.reader.trailsOf([this.editsOf(steps)], ["r1"]), to ?? from);
    const joined = identityAt(this.reader.trailsOf<Row>([this.editsOf(earlier), this.countsOf([last])], ["r1", "r2"]), to ?? from);
    this.compare(grown, joined, `${steps.join(", ")}, joined identity`);
    if (!Object.isUndefined(before) && !Object.isUndefined(grown))
      this.compare(before, grown, `${steps.join(", ")}, grown identity`);
  }

  private editsOf(steps: readonly string[]): readonly FileEdit[] {
    return FileFollowerTests.kept(this.edits, steps, () => this.reader.followedFilesOf(FileFollowerTests.message(steps)));
  }

  private countsOf(steps: readonly string[]): readonly FileChangeSummary[] {
    return FileFollowerTests.kept(this.counts, steps, () => this.reader.summariesIn(FileFollowerTests.message(steps).details)
      .map(t => FileChangeSummary.fromJson(JSON.parse(JSON.stringify(t.toJson())))));
  }

  private static *ordersOf(steps: readonly string[], present: ReadonlyMap<string, boolean>): Generator<readonly string[]> {
    if (steps.length > 0)
      yield steps;
    if (steps.length === FileFollowerTests.stepCount)
      return;
    const known = FileFollowerTests.paths.slice(0, present.size + 1);
    for (const path of known) {
      const files = new Map([...present, [path, true] as const]);
      yield* FileFollowerTests.ordersOf([...steps, `${steps.length} write ${path}`], files);
      if (present.get(path) === false)
        continue;
      yield* FileFollowerTests.ordersOf([...steps, `${steps.length} edit ${path}`], files);
      yield* FileFollowerTests.ordersOf([...steps, `${steps.length} delete ${path}`], new Map([...files, [path, false]]));
      for (const to of FileFollowerTests.paths.slice(0, files.size + 1).filter(t => t !== path))
        yield* FileFollowerTests.ordersOf([...steps, `${steps.length} move ${path}>${to}`], new Map([...files, [path, false], [to, true]]));
    }
  }

  private static kept<T>(held: Map<string, T>, steps: readonly string[], read: () => T): T {
    const key = steps.join();
    const value = held.get(key) ?? read();
    held.set(key, value);
    return value;
  }

  private static linesOf(trails: readonly FileTrail<FileEdit>[]): string {
    return trails.map(t => `${FileFollowerTests.nameOf(t)} ${t.counted.flatMap(u => u.lines.map(v => v.text)).toSorted().join(",")}`).join("; ");
  }

  private static inStepOrder(lines: string): string {
    return lines.split(",").toSorted((a, b) => a.slice(1).localeCompare(b.slice(1))).join();
  }

  private static totalsOf(trails: readonly FileTrail<Row>[]): string {
    return trails.map(t => `${FileFollowerTests.nameOf(t)} +${t.counted.reduce((sum, u) => sum + u.additions, 0)} -${t.counted.reduce((sum, u) => sum + u.deletions, 0)}`)
      .join("; ");
  }

  private static nameOf(trail: FileTrail<Row>): string {
    return `${trail.earlierPaths[0] ?? trail.path}>${trail.path} ${trail.kind}`;
  }

  private static stepOf(step: string): JsonValue {
    const [index = String.empty, name = String.empty, place = String.empty] = step.split(" ");
    const [path = String.empty, to] = place.split(">");
    if (!Object.isUndefined(to))
      return { path, kind: { type: "update", move_path: to }, diff: String.empty };
    return { path, kind: name === "write" ? "add" : name === "delete" ? "delete" : "update",
      diff: name === "write" ? `+w${index}` : name === "delete" ? `-d${index}` : `-e${index}\n+f${index}` };
  }

  private static message(steps: readonly string[]): Message {
    return new Message("m", "c", 0, MessageAuthor.User, null, MessageStatus.Completed, steps.map((step, index) =>
      new MessageDetail(index, DetailKind.FileChange, "change", { tool: "patch", changes: [FileFollowerTests.stepOf(step)] }, "t")), null, "t", null, "t");
  }
}
