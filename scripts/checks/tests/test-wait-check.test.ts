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
const GONE = `README.md:5: lists ${FILE}, which no longer pauses for a fixed time with \`${CALL}\``;

const repositories: CheckRepository[] = [];

class PauseRepository {
  public static async runAsync(rows: readonly string[], text: string): Promise<CheckRun> {
    const readme = `### Fixed pauses\n\n| Test file | Why it pauses |\n|---|---|\n${rows.join("\n")}\n`;
    const repository = await CheckRepository.createAsync({
      "README.md": readme,
      [FILE]: text,
      "src/noldova.teamrun.window/tests/fixtures/wait.fixture.ts": "export const ready = true;\n",
      "src/noldova.teamrun.window/tests/app/sample.spec.ts": "export const ready = true;\n"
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

  it("still lets a file listed without a call pause anywhere", async () => {
    const { passed, lines } = await PauseRepository.runAsync([WHOLE], TIMER + SECOND);

    assert.deepEqual(lines, [CHECKED]);
    assert.equal(passed, true);
  });

  it("refuses every pause in a file the table doesn't list", async () => {
    const { passed, lines } = await PauseRepository.runAsync(["| `src/other.test.ts` | It pauses. |"], TIMER + SECOND);

    assert.deepEqual(lines.slice(0, 2), [`${FILE}:2:17: pauses for a fixed time`, `${FILE}:5:3: pauses for a fixed time`]);
    assert.equal(passed, false);
  });
});
