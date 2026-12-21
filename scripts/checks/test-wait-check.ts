/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";
import ts from "typescript";

import type { RepositoryFiles } from "../repository/repository-files.ts";
import { SourceFile } from "../structure/source-file.ts";
import { SourceTree } from "../structure/source-tree.ts";
import type { ICheck } from "./interfaces/i-check.ts";
import { ListedPause } from "./listed-pause.ts";

export class TestWaitCheck implements ICheck {
  private static readonly CONTRACT_FILE: string = "README.md";
  private static readonly LIST_HEADER: string = "| Test file | Why it pauses |";
  private static readonly LIST_ROW: RegExp = /^\| `([^`]+)`(?:, only `([^`]+)`)? \| .+ \|$/;
  private static readonly TABLE_ROW_PREFIX: string = "|";
  private static readonly SOURCE_FOLDER: string = "src/";
  private static readonly SOURCE_PATH: string = "scripts/checks/test-wait-check.ts";
  private static readonly TIMER: string = "setTimeout";
  private static readonly TIMER_MODULES: readonly string[] = ["timers/promises", "node:timers/promises"];
  private static readonly TIMER_EXPORTS: readonly string[] = ["setTimeout", "scheduler"];
  private static readonly SCHEDULER: string = "scheduler";
  private static readonly SCHEDULER_WAIT: string = "wait";
  private static readonly ATOMICS: string = "Atomics";
  private static readonly ATOMICS_WAITS: readonly string[] = ["wait", "waitAsync"];
  private static readonly PAGE_WAIT: string = "waitForTimeout";
  private static readonly PROMISE: string = "Promise";
  private static readonly VITEST_WAIT: string = "waitFor";
  private static readonly WINDOW_TESTS: string = "src/noldova.teamrun.window/tests/";
  private static readonly WAIT_FIXTURE: string = "src/noldova.teamrun.window/tests/fixtures/wait.fixture.ts";
  private static readonly SAMPLE_SPEC: string = "src/noldova.teamrun.window/tests/app/sample.spec.ts";
  private static readonly SAMPLES: readonly { readonly expectation: string; readonly file: string; readonly text: string; readonly lines: readonly number[] }[] = [
    { expectation: "it refuses vi.waitFor in a Window spec", file: TestWaitCheck.SAMPLE_SPEC, text: "const ready = 1;\nawait vi.waitFor(() => expect(ready).toBe(1));\n", lines: [2] },
    { expectation: `it allows vi.waitFor in ${TestWaitCheck.WAIT_FIXTURE}`, file: TestWaitCheck.WAIT_FIXTURE, text: "return vi.waitFor(check, { interval: 1 });\n", lines: [] },
    { expectation: "it allows vi.waitFor inside a string", file: TestWaitCheck.SAMPLE_SPEC, text: "const text = \"await vi.waitFor(check)\";\n", lines: [] },
    { expectation: "it refuses a waitFor taken from vi", file: TestWaitCheck.SAMPLE_SPEC, text: "const { waitFor } = vi;\nawait waitFor(check);\n", lines: [1, 2] },
    { expectation: "it refuses vi[\"waitFor\"]", file: TestWaitCheck.SAMPLE_SPEC, text: "await vi[\"waitFor\"](check);\n", lines: [1] },
    { expectation: "it allows vi.waitFor inside a comment", file: TestWaitCheck.SAMPLE_SPEC,
      text: "// await vi.waitFor(check);\n/*\nawait vi.waitFor(check);\n*/\n", lines: [] },
    { expectation: "it refuses a waitFor taken from vi under a computed key", file: TestWaitCheck.SAMPLE_SPEC,
      text: "const { [\"waitFor\"]: retry } = vi;\nawait retry(check);\n", lines: [1] },
    { expectation: "it refuses a waitFor taken from vi under a quoted key", file: TestWaitCheck.SAMPLE_SPEC,
      text: "const { 'waitFor': retry } = vi;\nawait retry(check);\n", lines: [1] },
    { expectation: "it refuses a waitFor taken from vi in an assignment", file: TestWaitCheck.SAMPLE_SPEC,
      text: "let retry;\n({ [`waitFor`]: retry } = vi);\n", lines: [2] },
    { expectation: "it allows waitFor as plain text", file: TestWaitCheck.SAMPLE_SPEC, text: "const text = \"waitFor\";\n", lines: [] }
  ];
  private static readonly LINE_SEPARATOR: string = "\n";

  private readonly root: string;
  private readonly files: RepositoryFiles;

  public readonly title: string = "Test waits";

  public constructor(root: string, files: RepositoryFiles) {
    this.root = root;
    this.files = files;
  }

  public async runAsync(output: Writable): Promise<boolean> {
    const files = await this.files.listAsync();
    const findings: string[] = [];
    const listed = files.includes(TestWaitCheck.CONTRACT_FILE) ? await this.readListAsync(findings) : new Map<string, ListedPause>();
    const testFiles = files.filter(t => TestWaitCheck.isTestFile(t));
    const pausing = new Set<string>();
    for (const file of testFiles) {
      const text = await readFile(path.join(this.root, file), "utf8");
      const source = TestWaitCheck.parse(file, text);
      const pauses = TestWaitCheck.findPauses(source);
      const listing = listed.get(file);
      const call = Object.isUndefined(listing) ? null : listing.call;
      const kept = Object.isNull(call) ? undefined : pauses.find(t => t.getText(source) === call);
      if (Object.isNull(call) ? pauses.length > 0 : !Object.isUndefined(kept))
        pausing.add(file);
      if (Object.isUndefined(listing))
        findings.push(...pauses.map(t => `${TestWaitCheck.placeOf(file, source, t)}: pauses for a fixed time; wait for the event or the condition instead, ` +
          "with the wait that README.md, Fixed pauses, names for this kind of test, or list the file there with its reason."));
      else if (!Object.isNull(call))
        findings.push(...pauses.filter(t => t !== kept).map(t =>
          `${TestWaitCheck.placeOf(file, source, t)}: pauses for a fixed time outside \`${call}\`, ` +
          "the one pause README.md, Fixed pauses, lists for this file; wait for the event or the condition instead."));
      findings.push(...TestWaitCheck.findVitestWaits(file, text).map(t =>
        `${file}:${t}: uses vi.waitFor, which checks every 50 ms; wait with Wait.until from ${TestWaitCheck.WAIT_FIXTURE}, which checks every millisecond, as README.md, Fixed pauses, says.`));
    }
    if (!files.includes(TestWaitCheck.WAIT_FIXTURE))
      findings.push(`${TestWaitCheck.SOURCE_PATH}: ${TestWaitCheck.WAIT_FIXTURE} is missing; move the rule on vi.waitFor to where the Window specs' wait now is.`);
    if (!testFiles.some(t => t.startsWith(TestWaitCheck.WINDOW_TESTS) && t !== TestWaitCheck.WAIT_FIXTURE))
      findings.push(`${TestWaitCheck.SOURCE_PATH}: no test files are under ${TestWaitCheck.WINDOW_TESTS}, so the rule on vi.waitFor checks nothing; move it to where the Window specs now are.`);
    for (const sample of TestWaitCheck.SAMPLES)
      if (TestWaitCheck.findVitestWaits(sample.file, sample.text).join() !== sample.lines.join())
        findings.push(`${TestWaitCheck.SOURCE_PATH}: the rule on vi.waitFor no longer holds on its own sample: ${sample.expectation}.`);
    for (const [file, listing] of listed)
      if (!pausing.has(file))
        findings.push(`${TestWaitCheck.CONTRACT_FILE}:${listing.line}: lists ${file}, which no longer pauses for a fixed time` +
          `${Object.isNull(listing.call) ? "" : ` with \`${listing.call}\``}; remove its row.`);

    for (const finding of findings)
      output.write(`${finding}\n`);
    output.write(`Checked ${testFiles.length} test files for fixed pauses, and the Window specs for vi.waitFor; ${listed.size} may pause.\n`);
    return findings.length === 0;
  }

  private static isTestFile(file: string): boolean {
    if (!SourceFile.SCRIPT_EXTENSIONS.has(path.posix.extname(file)))
      return false;
    return file.startsWith(TestWaitCheck.SOURCE_FOLDER) && file.split("/").some(t => SourceTree.TEST_FOLDERS.has(t));
  }

  private static parse(file: string, text: string): ts.SourceFile {
    return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  }

  private static walk(node: ts.Node, visit: (node: ts.Node) => void): void {
    visit(node);
    ts.forEachChild(node, t => TestWaitCheck.walk(t, visit));
  }

  private static findPauses(source: ts.SourceFile): readonly ts.Node[] {
    const pauses: ts.Node[] = [];
    TestWaitCheck.walk(source, t => {
      if (TestWaitCheck.isPause(t))
        pauses.push(t);
    });
    return pauses;
  }

  private static isPause(node: ts.Node): boolean {
    if (ts.isImportDeclaration(node))
      return TestWaitCheck.importsTimers(node);
    if (!ts.isCallExpression(node))
      return false;
    const callee = node.expression;
    if (ts.isIdentifier(callee))
      return callee.text === TestWaitCheck.PAGE_WAIT || callee.text === TestWaitCheck.TIMER && TestWaitCheck.isTimed(node);
    if (!ts.isPropertyAccessExpression(callee))
      return false;
    const name = callee.name.text;
    const owner = TestWaitCheck.nameOf(callee.expression);
    return name === TestWaitCheck.PAGE_WAIT || owner === TestWaitCheck.SCHEDULER && name === TestWaitCheck.SCHEDULER_WAIT
      || owner === TestWaitCheck.ATOMICS && TestWaitCheck.ATOMICS_WAITS.includes(name);
  }

  private static importsTimers(node: ts.ImportDeclaration): boolean {
    const clause = node.importClause;
    if (!ts.isStringLiteral(node.moduleSpecifier) || !TestWaitCheck.TIMER_MODULES.includes(node.moduleSpecifier.text) || Object.isUndefined(clause))
      return false;
    if (!Object.isUndefined(clause.name))
      return true;
    const bindings = clause.namedBindings;
    if (Object.isUndefined(bindings))
      return false;
    return ts.isNamespaceImport(bindings) || bindings.elements.some(t => TestWaitCheck.TIMER_EXPORTS.includes(TestWaitCheck.importedName(t)));
  }

  private static importedName(element: ts.ImportSpecifier): string {
    return Object.isUndefined(element.propertyName) ? element.name.text : element.propertyName.text;
  }

  private static nameOf(node: ts.Expression): string | null {
    if (ts.isIdentifier(node))
      return node.text;
    return ts.isPropertyAccessExpression(node) ? node.name.text : null;
  }

  private static isTimed(call: ts.CallExpression): boolean {
    const [first, ...rest] = call.arguments;
    if (Object.isUndefined(first))
      return false;
    return rest.length > 0 && ts.isIdentifier(first) || rest.some(t => ts.isNumericLiteral(t)) || TestWaitCheck.startsPromise(call);
  }

  private static startsPromise(call: ts.CallExpression): boolean {
    const statement = call.parent;
    const opens = ts.isExpressionStatement(statement) && ts.isBlock(statement.parent) && statement.parent.statements[0] === statement;
    const body: ts.Node = opens ? statement.parent : call;
    const executor = body.parent;
    if (!(ts.isArrowFunction(executor) || ts.isFunctionExpression(executor)) || executor.body !== body)
      return false;
    const created = executor.parent;
    return ts.isNewExpression(created) && ts.isIdentifier(created.expression) && created.expression.text === TestWaitCheck.PROMISE
      && !Object.isUndefined(created.arguments) && created.arguments[0] === executor;
  }

  private static placeOf(file: string, source: ts.SourceFile, node: ts.Node): string {
    const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
    return `${file}:${line + 1}:${character + 1}`;
  }

  private static findVitestWaits(file: string, text: string): readonly number[] {
    if (!file.startsWith(TestWaitCheck.WINDOW_TESTS) || file === TestWaitCheck.WAIT_FIXTURE)
      return [];
    const source = TestWaitCheck.parse(file, text);
    const lines = new Set<number>();
    TestWaitCheck.walk(source, t => {
      if (TestWaitCheck.isVitestWait(t))
        lines.add(source.getLineAndCharacterOfPosition(t.getStart(source)).line + 1);
    });
    return [...lines].sort((a, b) => a - b);
  }

  private static isVitestWait(node: ts.Node): boolean {
    if (ts.isIdentifier(node))
      return node.text === TestWaitCheck.VITEST_WAIT;
    if (!ts.isStringLiteralLike(node) || node.text !== TestWaitCheck.VITEST_WAIT)
      return false;
    const parent = node.parent;
    return ts.isComputedPropertyName(parent) || ts.isElementAccessExpression(parent) && parent.argumentExpression === node
      || ts.isPropertyAssignment(parent) && parent.name === node || ts.isBindingElement(parent) && parent.propertyName === node;
  }

  private async readListAsync(findings: string[]): Promise<ReadonlyMap<string, ListedPause>> {
    const lines = (await readFile(path.join(this.root, TestWaitCheck.CONTRACT_FILE), "utf8")).split(TestWaitCheck.LINE_SEPARATOR);
    const start = lines.indexOf(TestWaitCheck.LIST_HEADER);
    const files = new Map<string, ListedPause>();
    if (start === -1)
      return files;
    const first = start + 2;
    for (const [offset, line] of lines.slice(first).entries()) {
      if (!line.startsWith(TestWaitCheck.TABLE_ROW_PREFIX))
        break;
      const row = TestWaitCheck.LIST_ROW.exec(line);
      if (Object.isNull(row))
        continue;
      const [, file, call] = row;
      if (Object.isUndefined(file))
        continue;
      const listing = new ListedPause(first + offset + 1, Object.isUndefined(call) ? null : call);
      const earlier = files.get(file);
      if (Object.isUndefined(earlier))
        files.set(file, listing);
      else
        findings.push(`${TestWaitCheck.CONTRACT_FILE}:${listing.line}: lists ${file} again, after line ${earlier.line}; keep one row for each file.`);
    }
    return files;
  }
}
