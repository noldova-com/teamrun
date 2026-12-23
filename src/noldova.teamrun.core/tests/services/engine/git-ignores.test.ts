/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import { delimiter, extname, join } from "node:path";

import "@noldova/context.core";
import { Assert, Category, TestClass, TestMethod } from "@noldova/context.testing";
import { GitIgnores, type IgnoredPaths, Resources } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestProgram } from "../../fixtures/test-program.fixture.js";

@TestClass
export class GitIgnoresTests {
  private static readonly changed: readonly string[] = ["_build/deep/map.js", "base.txt", "debug.log", "kept.log", "src/chat.ts"];
  private static readonly program: string = `git${extname(process.execPath)}`;

  @TestMethod
  public async findsTheIgnoredFilesAndThoseInAnIgnoredFolderButNoTrackedFile(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);

    const found = await new GitIgnores().ignoredAsync(folder, GitIgnoresTests.changed);

    Assert.areEqual("_build/deep/map.js,debug.log:true", `${[...found.paths].join(",")}:${found.isChecked}`);
  }

  @TestMethod
  public async findsTheRemovedPathsOfAnIgnoredFolderAnIgnoredFileAndAFolderNotIgnoredButNoOtherRemovedPath(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    mkdirSync(join(folder, "pkg"));
    writeFileSync(join(folder, "pkg", "mod.py"), "mod\n");
    writeFileSync(join(folder, "pkg", "trace.log"), "trace\n");
    rmSync(join(folder, "_build"), { recursive: true });
    rmSync(join(folder, "debug.log"));
    rmSync(join(folder, "pkg"), { recursive: true });

    const found = await new GitIgnores().ignoredAsync(folder,
      [...GitIgnoresTests.changed, "pkg/mod.py", "pkg/trace.log", "gone/deep/a.txt", "gone/deep/run.log", "src/gone.ts"]);

    Assert.areEqual("_build/deep/map.js,debug.log,pkg/trace.log,gone/deep/run.log", [...found.paths].join(","));
  }

  @TestMethod
  public async asksGitNothingAboutRemovedTrackedFiles(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    for (const name of ["base.txt", "kept.log", "src/chat.ts"])
      rmSync(join(folder, name));
    const trace = join(directory.path, "trace.txt");

    const found = await GitIgnoresTests.withVariableAsync("GIT_TRACE", trace, () => new GitIgnores().ignoredAsync(folder, ["base.txt", "kept.log", "src/chat.ts"]));

    const traced = readFileSync(trace, "utf8");
    Assert.areEqual(0, found.paths.size);
    Assert.areEqual("true false", [traced.includes("ls-files -z --stage"), traced.includes("check-ignore")].map(String).join(" "));
  }

  @TestMethod
  public async asksGitAboutTheChangedPathsOnlyAndNeverListsTheWholeFolder(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    const trace = join(directory.path, "trace.txt");

    const found = await GitIgnoresTests.withVariableAsync("GIT_TRACE", trace, () => new GitIgnores().ignoredAsync(folder, GitIgnoresTests.changed));

    const traced = readFileSync(trace, "utf8");
    Assert.areEqual("_build/deep/map.js,debug.log", [...found.paths].join(","));
    Assert.areEqual("true false", [traced.includes("check-ignore -z --stdin"), traced.includes("--others")].map(String).join(" "));
  }

  @TestMethod
  public async ignoresNothingWhenGitCantBeStartedForTheFolder(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);

    const found = await new GitIgnores().ignoredAsync(`${folder}\0`, GitIgnoresTests.changed);

    Assert.areEqual(0, found.paths.size);
  }

  @TestMethod
  public async letsAFailureThatIsntGitsThrough(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    const paths = new UnreadablePaths();
    paths.push(...GitIgnoresTests.changed);

    const thrown = await Assert.throwsAsync(() => new GitIgnores().ignoredAsync(folder, paths), Error);

    Assert.areEqual(UnreadablePaths.refusal, thrown.message);
  }

  @TestMethod
  public async passesOverAPathFolderItCantReadAndFindsGitAfterIt(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    const unreadable = join(directory.path, "x".repeat(300));

    const found = await GitIgnoresTests.withVariableAsync("PATH", [unreadable, String(process.env["PATH"])].join(delimiter),
      () => new GitIgnores().ignoredAsync(folder, GitIgnoresTests.changed));

    Assert.areEqual("_build/deep/map.js,debug.log", [...found.paths].join(","));
  }

  @TestMethod
  public async asksNothingAboutAPathOutsideTheFolderAndFindsTheOthers(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);

    const found = await new GitIgnores().ignoredAsync(folder, [...GitIgnoresTests.changed, "../outside.log"]);

    Assert.areEqual("_build/deep/map.js,debug.log", [...found.paths].join(","));
  }

  @TestMethod
  public async takesAPathWhoseNameStartsWithAColonAsAPathAndNotAsPathspecMagic(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    writeFileSync(join(folder, ".gitignore"), "/_build/\n*.log\n/out/\n");

    const found = await new GitIgnores().ignoredAsync(folder, [...GitIgnoresTests.changed, ":out/a.js", ":!x.txt"]);

    Assert.areEqual("_build/deep/map.js,debug.log", [...found.paths].join(","));
  }

  @Category("SystemTool")
  @TestMethod
  public runsUnderATimeLimitAboveTwoGitCallsWhenItRunsTheSystemsGit(): void {
    const budget = process.env["NOLDOVA_TEST_BUDGET"];

    Assert.isTrue(Number(budget) >= 2 * Resources.gitTimeout, String(budget));
  }

  @Category("SystemTool")
  @TestMethod
  public async passesOverMacOSsStandInGitWhenTheActiveDeveloperFolderIsMissing(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    const missing = join(directory.path, "Developer");
    const check = (): Promise<IgnoredPaths> => new GitIgnores().ignoredAsync(folder, GitIgnoresTests.changed);
    const fromUsrBin = (): Promise<IgnoredPaths> => GitIgnoresTests.withVariableAsync("PATH", "/usr/bin", check);

    const passedOver = await GitIgnoresTests.withVariableAsync("DEVELOPER_DIR", missing, fromUsrBin);
    const kept = await GitIgnoresTests.withVariableAsync("DEVELOPER_DIR", null, fromUsrBin);
    const elsewhere = await GitIgnoresTests.withVariableAsync("DEVELOPER_DIR", missing, check);

    const expected: Readonly<Record<string, readonly number[]>> = { darwin: [0, 2], linux: [2, 2, 2], win32: [0, 0, 2] };
    const sizes = [passedOver.paths.size, kept.paths.size, ...process.platform === "darwin" ? [] : [elsewhere.paths.size]];
    Assert.areEqual(JSON.stringify(expected[process.platform]), JSON.stringify(sizes));
  }

  @TestMethod
  public async findsTheIgnoredPathsBesideAChangeInsideASubmodule(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    const inner = join(folder, "inner");
    GitIgnoresTests.git(directory.path, "init", "-q", inner);
    writeFileSync(join(inner, "a.txt"), "inner\n");
    GitIgnoresTests.git(inner, "add", "a.txt");
    GitIgnoresTests.git(inner, "commit", "-qm", "inner");
    GitIgnoresTests.git(folder, "add", "inner");
    GitIgnoresTests.git(folder, "commit", "-qm", "submodule");
    writeFileSync(join(inner, "new.txt"), "new\n");
    rmSync(join(folder, "debug.log"));

    const found = await new GitIgnores().ignoredAsync(folder, ["_build/deep/map.js", "inner/new.txt", "inner/gen/x.txt", "debug.log", "base.txt"]);

    Assert.areEqual("_build/deep/map.js,debug.log", [...found.paths].join(","));
  }

  @TestMethod
  public async runsNeitherTheFoldersFsmonitorProgramNorAGitInTheFolder(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    GitIgnoresTests.git(folder, "config", "core.fsmonitor", "echo ran > fsmonitor-ran.txt");
    writeFileSync(join(folder, GitIgnoresTests.program), "not a program\n");

    const found = await new GitIgnores().ignoredAsync(folder, GitIgnoresTests.changed);

    Assert.areEqual("_build/deep/map.js,debug.log", [...found.paths].join(","));
    Assert.isFalse(existsSync(join(folder, "fsmonitor-ran.txt")));
  }

  @TestMethod
  public async ignoresNothingWhenNoGitIsFoundOrTheGitFoundCantStart(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    const programs = join(directory.path, "programs");
    mkdirSync(programs);
    writeFileSync(join(programs, GitIgnoresTests.program), "not a program\n");

    const missing = await GitIgnoresTests.withVariableAsync("PATH", ["relative", join(directory.path, "none")].join(delimiter),
      () => new GitIgnores().ignoredAsync(folder, GitIgnoresTests.changed));
    const broken = await GitIgnoresTests.withVariableAsync("PATH", ["relative", programs].join(delimiter),
      () => new GitIgnores().ignoredAsync(folder, GitIgnoresTests.changed));

    Assert.areEqual(JSON.stringify([0, 0, false, false]), JSON.stringify([missing.paths.size, broken.paths.size, missing.isChecked, broken.isChecked]));
  }

  @TestMethod
  public async answersOnceGitHasEndedWhileAProgramGitLeftHoldsItsOutput(): Promise<void> {
    if (process.platform === "win32")
      return;
    using directory = new TemporaryDataDirectory();
    const programs = join(directory.path, "programs");
    const holder = join(directory.path, "holder");
    mkdirSync(programs);
    writeFileSync(join(programs, "git"), `#!/bin/sh\nsleep 90 &\nprintf %s $! > "${holder}.part"\nmv "${holder}.part" "${holder}"\necho 0123456789\n`, { mode: 0o755 });

    let isBefore: boolean;
    let isHeld: boolean;
    try {
      isBefore = await GitIgnoresTests.withVariableAsync("PATH", [programs, process.env["PATH"]].join(delimiter),
        () => new GitIgnores().hasHistoryBeforeAsync(directory.path, Date.UTC(2100, 0), new AbortController().signal));
      isHeld = TestProgram.runs(TestProgram.readId(holder));
    }
    finally {
      TestProgram.end(TestProgram.readId(holder));
    }

    Assert.areEqual("true true", `${isBefore} ${isHeld}`);
  }

  @TestMethod
  public async ignoresNothingWhenGitRunsPastItsTime(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    const never = await GitIgnoresTests.neverAnsweredAsync(directory.path);
    GitIgnoresTests.git(folder, "config", "include.path", never.path);

    let found: IgnoredPaths;
    try {
      found = await GitIgnoresTests.withVariableAsync("TEAMRUN_GIT_TIMEOUT_MS", "500",
        () => new GitIgnores().ignoredAsync(folder, GitIgnoresTests.changed));
    }
    finally {
      never.close();
    }

    Assert.areEqual("0:false", `${found.paths.size}:${found.isChecked}`);
  }

  @TestMethod
  public async ignoresNothingForACheckStoppedWhileGitRunsAndSettlesOnlyOnceGitHasLeftTheFolder(): Promise<void> {
    const directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    const never = await GitIgnoresTests.neverAnsweredAsync(directory.path);
    GitIgnoresTests.git(folder, "config", "include.path", never.path);
    const controller = new AbortController();

    let found: IgnoredPaths;
    try {
      const pending = new GitIgnores().ignoredAsync(folder, GitIgnoresTests.changed, controller.signal);
      controller.abort();
      found = await pending;
    }
    finally {
      never.close();
    }
    rmSync(directory.path, { recursive: true });

    Assert.areEqual("0:false", `${found.paths.size}:${found.isChecked}`);
  }

  @TestMethod
  public async ignoresNothingForACheckStoppedBeforeItStarts(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);

    const stopped = await new GitIgnores().ignoredAsync(folder, GitIgnoresTests.changed, AbortSignal.abort());

    Assert.areEqual("0:false", `${stopped.paths.size}:${stopped.isChecked}`);
  }

  @TestMethod
  public async findsThePathsOfACheckThatCouldBeStoppedButIsnt(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);

    const found = await new GitIgnores().ignoredAsync(folder, GitIgnoresTests.changed, new AbortController().signal);

    Assert.areEqual("_build/deep/map.js,debug.log", [...found.paths].join(","));
  }

  @TestMethod
  public async ignoresNothingInAFolderOutsideEveryRepository(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = join(directory.path, "plain");
    mkdirSync(folder);
    writeFileSync(join(folder, "debug.log"), "debug\n");

    const found = await new GitIgnores().ignoredAsync(folder, ["debug.log"]);

    Assert.areEqual("0:true", `${found.paths.size}:${found.isChecked}`);
  }

  @TestMethod
  public async neverUsesAParentCommitOrAssumesHistoryWhenGitIsMissing(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = GitIgnoresTests.repository(directory.path);
    const nested = join(folder, "nested");
    mkdirSync(join(nested, ".git"), { recursive: true });
    const check = (path: string): Promise<boolean> => new GitIgnores().hasHistoryBeforeAsync(path, Date.UTC(2100, 0), new AbortController().signal);

    Assert.isTrue(await check(folder));
    Assert.isFalse(await check(nested));
    Assert.isFalse(await GitIgnoresTests.withVariableAsync("PATH", join(directory.path, "missing"), () => check(folder)));
  }

  @TestMethod
  public async propagatesAnUnexpectedFailureWhileCheckingHistory(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = directory.path;
    const signal = new AbortController().signal;
    const failure = new Error("Cannot register the abort listener.");
    signal.addEventListener = () => {
      throw failure;
    };

    const thrown = await Assert.throwsAsync(() => new GitIgnores().hasHistoryBeforeAsync(folder, Date.UTC(2100, 0), signal), Error);

    Assert.isTrue(thrown === failure);
  }

  @TestMethod
  public async checksNothingWhenNoPathIsGiven(): Promise<void> {
    using directory = new TemporaryDataDirectory();

    const found = await new GitIgnores().ignoredAsync(GitIgnoresTests.repository(directory.path), []);

    Assert.areEqual("0:true", `${found.paths.size}:${found.isChecked}`);
  }

  private static async withVariableAsync<T>(name: string, value: string | null, action: () => Promise<T>): Promise<T> {
    const previous = process.env[name];
    GitIgnoresTests.setVariable(name, value ?? undefined);
    try {
      return await action();
    }
    finally {
      GitIgnoresTests.setVariable(name, previous);
    }
  }

  private static setVariable(name: string, value: string | undefined): void {
    if (value === undefined)
      delete process.env[name];
    else
      process.env[name] = value;
  }

  private static repository(parent: string): string {
    const folder = join(parent, "repo");
    GitIgnoresTests.git(parent, "init", "-q", folder);
    mkdirSync(join(folder, "_build", "deep"), { recursive: true });
    mkdirSync(join(folder, "src"));
    const files: Readonly<Record<string, string>> = { ".gitignore": "/_build/\n*.log\n", "base.txt": "base\n", "kept.log": "kept\n",
      "src/chat.ts": "chat\n", "_build/deep/map.js": "map\n", "debug.log": "debug\n" };
    for (const [name, content] of Object.entries(files))
      writeFileSync(join(folder, name), content);
    GitIgnoresTests.git(folder, "add", ".gitignore", "base.txt", "src/chat.ts");
    GitIgnoresTests.git(folder, "add", "-f", "kept.log");
    GitIgnoresTests.git(folder, "commit", "-qm", "base");
    return folder;
  }

  private static async neverAnsweredAsync(parent: string): Promise<NeverAnswered> {
    if (process.platform !== "win32") {
      const path = join(parent, "never");
      execFileSync("mkfifo", [path]);
      return new NeverAnswered(path, () => undefined);
    }
    const sockets: Socket[] = [];
    const server = createServer(t => sockets.push(t));
    const path = `\\\\.\\pipe\\teamrun-${randomUUID()}`;
    await new Promise<void>(resolve => server.listen(path, resolve));
    return new NeverAnswered(path.replaceAll("\\", "/"), () => {
      for (const socket of sockets)
        socket.destroy();
      server.close();
    });
  }

  private static git(folder: string, ...args: string[]): void {
    execFileSync("git", ["-c", "user.name=TeamRun", "-c", "user.email=teamrun@example.com", "-c", "protocol.file.allow=always", ...args],
      { cwd: folder, windowsHide: true, stdio: "ignore" });
  }
}

class NeverAnswered {
  public readonly path: string;
  public readonly close: () => void;

  public constructor(path: string, close: () => void) {
    this.path = path;
    this.close = close;
  }
}

class UnreadablePaths extends Array<string> {
  public static readonly refusal: string = "The paths can't be read.";

  public override filter(): never {
    throw new Error(UnreadablePaths.refusal);
  }
}
