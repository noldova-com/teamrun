/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { TestWaitCheck } from "../test-wait-check.ts";
import { CheckRepository } from "./fixtures/check-repository.fixture.ts";
import type { CheckRun } from "./fixtures/check-run.fixture.ts";

const FILE = "src/noldova.teamrun.runtime/tests/fixtures/sample-clock.fixture.ts";
const CALL = "setTimeout(resolve, milliseconds)";
const NAMED = `| \`${FILE}\`, only \`${CALL}\` | The deadline. |`;
const WHOLE = `| \`${FILE}\` | It pauses. |`;
const OPEN = "export const wait = (milliseconds: number, done: () => void): Promise<void> => new Promise(resolve => {\n";
const CLOSE = "});\n";
const TIMER = `${OPEN}  const timer = setTimeout(resolve, milliseconds);\n${CLOSE}`;
const SECOND = "export const pause = (done: () => void): void => {\n  setTimeout(done, 10);\n};\n";
const CHECKED = "Checked 3 test files for fixed pauses, and the Window specs for vi.waitFor";
const GLOB = "  // Match src/*.ts\n  setTimeout(done, 10);\n";
const ADDRESS = "  /* https://example.com */ setTimeout(done, 10);\n";
const KINDS = [
  "import { setTimeout as sleep } from \"node:timers/promises\";",
  "export const a = (delay: number): Promise<void> => new Promise(resolve => { setTimeout(() => resolve(), delay); });",
  "export const b = async (page: { waitForTimeout(ms: number): Promise<void> }): Promise<void> => await page.waitForTimeout(5);",
  "export const c = (): string => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);",
  "export const d = async (): Promise<void> => await scheduler.wait(5);",
  "export const e = (done: () => void): void => { clearTimeout(globalThis.setTimeout(done, 5)); clearTimeout(setTimeout(done)); };"
].join("\n");
const OTHER = "| `src/other.test.ts` | It pauses. |";
const GONE = `README.md:5: lists ${FILE}, which no longer pauses for a fixed time with \`${CALL}\``;

const SPEC = "src/noldova.teamrun.window/tests/app/sample.spec.ts";
const READY = "export const ready = true;\n";
const WAITS: readonly (readonly [string, string])[] = [
  ["a call", "await vi.waitFor(check);"],
  ["element access", "await vi[\"waitFor\"](check);"],
  ["element access with a template", "await vi[`waitFor`](check);"],
  ["a plain key", "const { waitFor } = vi;"],
  ["an alias", "const { waitFor: retry } = vi;"],
  ["a quoted key", "const { \"waitFor\": retry } = vi;"],
  ["a single-quoted key", "const { 'waitFor': retry } = vi;"],
  ["a computed key", "const { [\"waitFor\"]: retry } = vi;"],
  ["a computed single-quoted key", "const { ['waitFor']: retry } = vi;"],
  ["a computed key in a parameter", "export const take = ({ [\"waitFor\"]: retry }: typeof vi): unknown => retry;"],
  ["a computed key in an assignment", "let retry: unknown; ({ [\"waitFor\"]: retry } = vi);"],
  ["a quoted key in an assignment", "let retry: unknown; ({ \"waitFor\": retry } = vi);"],
  ["a property read into another name", "const retry = vi.waitFor;"]
];

const repositories: CheckRepository[] = [];

class PauseRepository {
  public static async runAsync(rows: readonly string[], text: string, spec: string = "export const ready = true;\n"): Promise<CheckRun> {
    const readme = `### Fixed pauses\n\n| Test file | Why it pauses |\n|---|---|\n${rows.join("\n")}\n`;
    const repository = await CheckRepository.createAsync({
      "README.md": readme,
      [FILE]: text,
      "src/noldova.teamrun.window/tests/fixtures/wait.fixture.ts": "export const ready = true;\n",
      [SPEC]: spec
    });
    repositories.push(repository);
    return await repository.runAsync(new TestWaitCheck(repository.root, repository.files));
  }

  public static outside(line: number, column: number): string {
    return `${FILE}:${line}:${column}: pauses for a fixed time outside \`${CALL}\`, the one pause README.md, Fixed pauses, lists for this file`;
  }

  public static again(line: number, earlier: number): string {
    return `README.md:${line}: lists ${FILE} again, after line ${earlier}`;
  }
}

describe("TestWaitCheck", () => {
  afterEach(async () => {
    await Promise.all(repositories.splice(0).map(async t => await t.removeAsync()));
  });

  it("lets a file listed with one call pause on that call", async () => {
    const { passed, lines } = await PauseRepository.runAsync([NAMED], TIMER);

    assert.deepEqual(lines, [CHECKED]);
    assert.equal(passed, true);
  });

  it("refuses a second pause in a file listed with one call, at its place only", async () => {
    const { passed, lines } = await PauseRepository.runAsync([NAMED], TIMER + SECOND);

    assert.deepEqual(lines, [PauseRepository.outside(5, 3), CHECKED]);
    assert.equal(passed, false);
  });

  it("refuses a second timer on the line of the listed call, the same call too", async () => {
    const same = await PauseRepository.runAsync([NAMED], `${OPEN}  setTimeout(resolve, milliseconds); setTimeout(resolve, milliseconds);\n${CLOSE}`);
    const other = await PauseRepository.runAsync([NAMED], `${OPEN}  setTimeout(resolve, milliseconds); setTimeout(done, 10);\n${CLOSE}`);

    assert.deepEqual([same.lines, other.lines], [[PauseRepository.outside(2, 38), CHECKED], [PauseRepository.outside(2, 38), CHECKED]]);
    assert.deepEqual([same.passed, other.passed], [false, false]);
  });

  it("refuses another pause beside the listed call's text in a comment or a string", async () => {
    const commented = await PauseRepository.runAsync([NAMED], `${OPEN}  setTimeout(done, 10); // setTimeout(resolve, milliseconds)\n${CLOSE}`);
    const quoted = await PauseRepository.runAsync([NAMED],
      `${OPEN}  const text = "setTimeout(resolve, milliseconds)"; setTimeout(() => done(), 10);\n${CLOSE}`);

    assert.deepEqual([commented.lines, quoted.lines], [[PauseRepository.outside(2, 3), GONE, CHECKED], [PauseRepository.outside(2, 53), GONE, CHECKED]]);
    assert.deepEqual([commented.passed, quoted.passed], [false, false]);
  });

  it("finds a pause after a line comment that holds a glob or a closed block comment that holds an address", async () => {
    const glob = await PauseRepository.runAsync([OTHER], `${OPEN}${GLOB}${CLOSE}`);
    const address = await PauseRepository.runAsync([OTHER], `${OPEN}${ADDRESS}${CLOSE}`);

    assert.deepEqual([glob.lines[0], address.lines[0]], [`${FILE}:3:3: pauses for a fixed time`, `${FILE}:2:29: pauses for a fixed time`]);
    assert.deepEqual([glob.passed, address.passed], [false, false]);
  });

  it("refuses a pause after those comments below the listed call", async () => {
    const { passed, lines } = await PauseRepository.runAsync([NAMED], `${OPEN}  const timer = setTimeout(resolve, milliseconds);\n${GLOB}${ADDRESS}${CLOSE}`);

    assert.deepEqual(lines, [PauseRepository.outside(4, 3), PauseRepository.outside(5, 29), CHECKED]);
    assert.equal(passed, false);
  });

  it("finds each kind of fixed pause, and not a timer without a delay or one on another object", async () => {
    const { passed, lines } = await PauseRepository.runAsync([OTHER], KINDS);
    const places = ["1:1", "2:77", "3:102", "4:32", "5:51"];

    assert.deepEqual(lines.slice(0, 5), places.map(t => `${FILE}:${t}: pauses for a fixed time`));
    assert.equal(lines[5], "README.md:5: lists src/other.test.ts, which no longer pauses for a fixed time");
    assert.equal(passed, false);
  });

  it("refuses a row whose call is left only in a comment", async () => {
    const { passed, lines } = await PauseRepository.runAsync([NAMED], `${OPEN}  // const timer = setTimeout(resolve, milliseconds);\n${CLOSE}`);

    assert.deepEqual(lines, [GONE, CHECKED]);
    assert.equal(passed, false);
  });

  it("refuses a row whose call no longer pauses, and the file's other pause", async () => {
    const { passed, lines } = await PauseRepository.runAsync([NAMED], `export const ready = true;\n\n\n${SECOND}`);

    assert.deepEqual(lines, [PauseRepository.outside(5, 3), GONE, CHECKED]);
    assert.equal(passed, false);
  });

  it("refuses a second row for a file, in either order and with two calls, at both lines", async () => {
    const named = await PauseRepository.runAsync([NAMED, WHOLE], TIMER + SECOND);
    const whole = await PauseRepository.runAsync([WHOLE, NAMED], TIMER + SECOND);
    const calls = await PauseRepository.runAsync([NAMED, `| \`${FILE}\`, only \`setTimeout(done, 10)\` | The other one. |`], TIMER + SECOND);

    assert.deepEqual(named.lines, [PauseRepository.again(6, 5), PauseRepository.outside(5, 3), CHECKED]);
    assert.deepEqual(whole.lines, [PauseRepository.again(6, 5), CHECKED]);
    assert.deepEqual(calls.lines, [PauseRepository.again(6, 5), PauseRepository.outside(5, 3), CHECKED]);
    assert.deepEqual([named.passed, whole.passed, calls.passed], [false, false, false]);
  });

  for (const [way, line] of WAITS)
    it(`refuses vi.waitFor reached through ${way} in a Window spec`, async () => {
      const { passed, lines } = await PauseRepository.runAsync([], READY, `${line}\n`);

      assert.deepEqual(lines, [`${SPEC}:1: uses vi.waitFor, which checks every 50 ms`, CHECKED]);
      assert.equal(passed, false);
    });

  it("lets a Window spec hold waitFor as plain text, in a comment or as a string value", async () => {
    const spec = "const text = \"waitFor\";\n// vi.waitFor(check);\nconst call = \"vi.waitFor(check)\";\n";
    const { passed, lines } = await PauseRepository.runAsync([], READY, spec);

    assert.deepEqual(lines, [CHECKED]);
    assert.equal(passed, true);
  });

  it("still lets a file listed without a call pause anywhere", async () => {
    const { passed, lines } = await PauseRepository.runAsync([WHOLE], TIMER + SECOND);

    assert.deepEqual(lines, [CHECKED]);
    assert.equal(passed, true);
  });

  it("refuses every pause in a file the table doesn't list", async () => {
    const { passed, lines } = await PauseRepository.runAsync([OTHER], TIMER + SECOND);

    assert.deepEqual(lines.slice(0, 2), [`${FILE}:2:17: pauses for a fixed time`, `${FILE}:5:3: pauses for a fixed time`]);
    assert.equal(passed, false);
  });
});
