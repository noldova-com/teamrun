/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClaudeMemoryMerge } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class ClaudeMemoryMergeTests {
  private static readonly OLD: Date = new Date("2026-12-01T10:00:00.000Z");
  private static readonly NEW: Date = new Date("2026-12-05T10:00:00.000Z");
  private static readonly NEWEST: Date = new Date("2026-12-08T10:00:00.000Z");

  @TestMethod
  public async keepsTheTargetsIndexInItsOrderAndAddsEachLineTheOtherCopiesHoldThatItLacksExactlyNewestCopyFirst(): Promise<void> {
    using directory = new TemporaryDirectory();
    ClaudeMemoryMergeTests.write(directory.resolve("target", "MEMORY.md"), "# Memory\n- [Tabs](tabs.md)\n\n", ClaudeMemoryMergeTests.OLD);
    ClaudeMemoryMergeTests.write(directory.resolve("a", "MEMORY.md"), "- [Tabs](tabs.md)  \r\n- [Paths](paths.md)\r\n", ClaudeMemoryMergeTests.NEW);
    ClaudeMemoryMergeTests.write(directory.resolve("b", "MEMORY.md"), "\n- [Waits](waits.md)\n- [Paths](paths.md)", ClaudeMemoryMergeTests.NEWEST);

    await ClaudeMemoryMerge.mergeAsync(directory.resolve("target"), [directory.resolve("a"), directory.resolve("b")]);

    Assert.areEqual("# Memory\n- [Tabs](tabs.md)\n\n- [Waits](waits.md)\n- [Paths](paths.md)\n- [Tabs](tabs.md)  \n",
      readFileSync(directory.resolve("target", "MEMORY.md"), "utf8"));
    Assert.areEqual(ClaudeMemoryMergeTests.NEWEST.getTime(), statSync(directory.resolve("target", "MEMORY.md")).mtimeMs);
  }

  @TestMethod
  public async startsAMissingIndexFromTheNewestCopyAndALineBreakAfterAnIndexThatEndsWithoutOne(): Promise<void> {
    using directory = new TemporaryDirectory();
    ClaudeMemoryMergeTests.write(directory.resolve("a", "MEMORY.md"), "- [Tabs](tabs.md)\n", ClaudeMemoryMergeTests.OLD);
    ClaudeMemoryMergeTests.write(directory.resolve("b", "MEMORY.md"), "# Memory\n\n- [Paths](paths.md)", ClaudeMemoryMergeTests.NEW);
    ClaudeMemoryMergeTests.write(directory.resolve("single", "MEMORY.md"), "- [Only](only.md)", ClaudeMemoryMergeTests.OLD);
    ClaudeMemoryMergeTests.write(directory.resolve("ends", "MEMORY.md"), "- [Kept](kept.md)", ClaudeMemoryMergeTests.OLD);
    ClaudeMemoryMergeTests.write(directory.resolve("empty", "MEMORY.md"), "", ClaudeMemoryMergeTests.OLD);

    await ClaudeMemoryMerge.mergeAsync(directory.resolve("target"), [directory.resolve("a"), directory.resolve("b")]);
    await ClaudeMemoryMerge.mergeAsync(directory.resolve("alone"), [directory.resolve("single")]);
    await ClaudeMemoryMerge.mergeAsync(directory.resolve("ends"), [directory.resolve("a")]);
    await ClaudeMemoryMerge.mergeAsync(directory.resolve("empty"), [directory.resolve("a")]);

    Assert.areEqual(JSON.stringify(["# Memory\n\n- [Paths](paths.md)\n- [Tabs](tabs.md)\n", "- [Only](only.md)", "- [Kept](kept.md)\n- [Tabs](tabs.md)\n",
      "- [Tabs](tabs.md)\n"]), JSON.stringify(["target", "alone", "ends", "empty"].map(t => readFileSync(directory.resolve(t, "MEMORY.md"), "utf8"))));
  }

  @TestMethod
  public async leavesAnIndexThatHoldsEveryLineUntouched(): Promise<void> {
    using directory = new TemporaryDirectory();
    ClaudeMemoryMergeTests.write(directory.resolve("target", "MEMORY.md"), "- [Tabs](tabs.md)\n- [Paths](paths.md)\n", ClaudeMemoryMergeTests.OLD);
    ClaudeMemoryMergeTests.write(directory.resolve("a", "MEMORY.md"), "- [Paths](paths.md)\n", ClaudeMemoryMergeTests.NEWEST);

    await ClaudeMemoryMerge.mergeAsync(directory.resolve("target"), [directory.resolve("a")]);

    Assert.areEqual(ClaudeMemoryMergeTests.OLD.getTime(), statSync(directory.resolve("target", "MEMORY.md")).mtimeMs);
  }

  @TestMethod
  public async givesEveryOtherFileAtAnyDepthItsNewestCopyAndKeepsANewerOtherTextBesideTheTargetsOwnOnce(): Promise<void> {
    using directory = new TemporaryDirectory();
    const [a, b, target] = [directory.resolve("a"), directory.resolve("b"), directory.resolve("target")];
    ClaudeMemoryMergeTests.write(join(a, "tabs.md"), "tabs from a", ClaudeMemoryMergeTests.NEW);
    ClaudeMemoryMergeTests.write(join(b, "tabs.md"), "tabs from b", ClaudeMemoryMergeTests.OLD);
    ClaudeMemoryMergeTests.write(join(a, "paths.md"), "paths from a", ClaudeMemoryMergeTests.OLD);
    ClaudeMemoryMergeTests.write(join(b, "paths.md"), "paths from b", ClaudeMemoryMergeTests.NEW);
    ClaudeMemoryMergeTests.write(join(target, "paths.md"), "paths kept", ClaudeMemoryMergeTests.OLD);
    ClaudeMemoryMergeTests.write(join(a, "waits.md"), "waits from a", ClaudeMemoryMergeTests.NEW);
    ClaudeMemoryMergeTests.write(join(target, "waits.md"), "waits kept", ClaudeMemoryMergeTests.NEWEST);
    ClaudeMemoryMergeTests.write(join(a, "same.md"), "same", ClaudeMemoryMergeTests.NEWEST);
    ClaudeMemoryMergeTests.write(join(target, "same.md"), "same", ClaudeMemoryMergeTests.OLD);
    ClaudeMemoryMergeTests.write(join(b, "topics", "deep.md"), "deep from b", ClaudeMemoryMergeTests.OLD);
    ClaudeMemoryMergeTests.write(join(b, "left.md.teamrun-copy"), "half written", ClaudeMemoryMergeTests.OLD);

    await ClaudeMemoryMerge.mergeAsync(target, [a, b, directory.resolve("missing")]);
    await ClaudeMemoryMerge.mergeAsync(target, [b]);

    const kept = `paths.copy-${createHash("sha256").update("paths from b").digest("hex").slice(0, 8)}.md`;
    const read = (name: string): string => readFileSync(join(target, name), "utf8");
    Assert.areEqual(JSON.stringify(["tabs from a", "paths kept", "paths from b", "waits kept", "same", "deep from b"]),
      JSON.stringify(["tabs.md", "paths.md", kept, "waits.md", "same.md", join("topics", "deep.md")].map(read)));
    Assert.areEqual(JSON.stringify([ClaudeMemoryMergeTests.NEW.getTime(), ClaudeMemoryMergeTests.NEW.getTime(), ClaudeMemoryMergeTests.OLD.getTime()]),
      JSON.stringify(["tabs.md", kept, "same.md"].map(t => statSync(join(target, t)).mtimeMs)));
    Assert.areEqual(`${kept},paths.md,same.md,tabs.md,topics,waits.md`, readdirSync(target).sort().join(","));
    Assert.isTrue(existsSync(join(a, "tabs.md")) && existsSync(join(b, "tabs.md")));
  }

  @TestMethod
  public async rejectsASourceOrTargetFileItCantRead(): Promise<void> {
    using directory = new TemporaryDirectory();
    ClaudeMemoryMergeTests.write(directory.resolve("file"), "not a folder", ClaudeMemoryMergeTests.OLD);
    ClaudeMemoryMergeTests.write(directory.resolve("a", "MEMORY.md"), "- [Tabs](tabs.md)\n", ClaudeMemoryMergeTests.OLD);
    mkdirSync(directory.resolve("target", "MEMORY.md"), { recursive: true });

    const notAFolder = await Assert.throwsAsync(() => ClaudeMemoryMerge.mergeAsync(directory.resolve("other"), [directory.resolve("file")]), Error);
    const aFolder = await Assert.throwsAsync(() => ClaudeMemoryMerge.mergeAsync(directory.resolve("target"), [directory.resolve("a")]), Error);

    Assert.areEqual(JSON.stringify(["ENOTDIR", "EISDIR"]), JSON.stringify([notAFolder, aFolder].map(t => "code" in t ? t.code : null)));
  }

  private static write(file: string, text: string, modified: Date): void {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    utimesSync(file, modified, modified);
  }
}
