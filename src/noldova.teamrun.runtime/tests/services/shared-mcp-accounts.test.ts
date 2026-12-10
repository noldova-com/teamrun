/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { type IModuleLog, MethodFailureException } from "@noldova/desktop.runtime";
import { SharedMcpAccount } from "@noldova/teamrun.protocol";
import { type GitHubRepositoryQuery, type IGitHubAccess, type IGitHubGrant, type IGitHubRefusal, type IGitRemoteAddress, type IGitRepositories, Resources,
  SharedMcpAccounts } from "@noldova/teamrun.runtime";

class RecordingLog implements IModuleLog {
  public readonly lines: string[] = [];

  public write(message: string): void {
    this.lines.push(message);
  }
}

class Grant implements IGitHubGrant {
  public readonly token: string;
  public readonly login: string;

  public constructor(token: string, login: string) {
    this.token = token;
    this.login = login;
  }
}

class Refusal implements IGitHubRefusal {
  public readonly reason: string;

  public constructor(reason: string) {
    this.reason = reason;
  }
}

class OneAccount implements IGitHubAccess {
  public readonly signals: AbortSignal[] = [];
  public answer: IGitHubGrant | IGitHubRefusal = new Grant("gho_7c41a9", "octocat");

  public accessAsync(signal: AbortSignal): Promise<IGitHubGrant | IGitHubRefusal> {
    this.signals.push(signal);
    return Promise.resolve(this.answer);
  }
}

class FailingAccount implements IGitHubAccess {
  public accessAsync(): Promise<IGitHubGrant> {
    return Promise.reject(new Error("The sign-in can't be read."));
  }
}

class TwoAccounts implements IGitHubAccess {
  public readonly asked: string[] = [];

  public accessAsync(): Promise<IGitHubGrant> {
    this.asked.push("first");
    return Promise.resolve(new Grant("gho_first", "octocat"));
  }

  public accessForAsync(repository: GitHubRepositoryQuery): Promise<IGitHubGrant | IGitHubRefusal> {
    this.asked.push(`${repository.host} ${repository.path} ${repository.folder}`);
    if (repository.host !== "github.com")
      return Promise.resolve(new Refusal("The GitHub module gives other modules access to github.com only; other GitHub servers aren't served yet."));
    return Promise.resolve(repository.path === "noldova-com/second" ? new Grant("gho_second", "hubot") : new Grant("gho_first", "octocat"));
  }
}

class RemoteAddress implements IGitRemoteAddress {
  public readonly host: string | null;
  public readonly path: string | null;

  public constructor(host: string | null, path: string | null) {
    this.host = host;
    this.path = path;
  }
}

class Origins implements IGitRepositories {
  public readonly reads: string[] = [];
  public origin: IGitRemoteAddress | null = new RemoteAddress("github.com", "noldova-com/second");
  public failure: Error | null = null;

  public readRemoteAsync(folder: string, name: string): Promise<IGitRemoteAddress | null> {
    this.reads.push(`${folder} ${name}`);
    return Object.isNull(this.failure) ? Promise.resolve(this.origin) : Promise.reject(this.failure);
  }
}

@TestClass
export class SharedMcpAccountsTests {
  @TestMethod
  public async grantsTheGitHubModulesTokenWithNoExpiryAndRefusesWithItsReasonReadingItAfreshEachTime(): Promise<void> {
    const access = new OneAccount();
    const accounts = new SharedMcpAccounts(() => access, () => null, new RecordingLog());

    const granted = await accounts.accessAsync(SharedMcpAccount.GitHub, null);
    access.answer = new Refusal("Sign in to GitHub in Settings, GitHub.");
    const refused = await accounts.accessAsync(SharedMcpAccount.GitHub, null);

    Assert.areEqual(JSON.stringify(["gho_7c41a9", null, null]), JSON.stringify([granted.token, granted.expiresAt, granted.needsSignIn]));
    Assert.areEqual(JSON.stringify([String.empty, "Sign in to GitHub in Settings, GitHub."]), JSON.stringify([refused.token, refused.needsSignIn]));
    Assert.areEqual(2, access.signals.length);
    Assert.isFalse(access.signals.some(t => t.aborted));
  }

  @TestMethod
  public async asksForTheAccountThatReachesTheWorkingFoldersOriginWhenItIsntTheFirst(): Promise<void> {
    const access = new TwoAccounts();
    const origins = new Origins();
    const log = new RecordingLog();
    const accounts = new SharedMcpAccounts(() => access, () => origins, log);

    const second = await accounts.accessAsync(SharedMcpAccount.GitHub, "/work/second");
    const none = await accounts.accessAsync(SharedMcpAccount.GitHub, null);

    Assert.areEqual(JSON.stringify(["gho_second", "gho_first"]), JSON.stringify([second.token, none.token]));
    Assert.areEqual(JSON.stringify(["github.com noldova-com/second /work/second", "first"]), JSON.stringify(access.asked));
    Assert.areEqual(JSON.stringify(["/work/second origin"]), JSON.stringify(origins.reads));
    Assert.areEqual(0, log.lines.length);
  }

  @TestMethod
  public async asksForTheFirstAccountWithoutTheGitModuleAnOriginOnAHostAndPathOrAGitHubModuleThatKnowsRepositories(): Promise<void> {
    const access = new TwoAccounts();
    const origins = new Origins();
    const older = new OneAccount();
    older.answer = new Grant("gho_older", "octocat");
    const log = new RecordingLog();
    const withOrigins = new SharedMcpAccounts(() => access, () => origins, log);

    const noGit = await new SharedMcpAccounts(() => access, () => null, log).accessAsync(SharedMcpAccount.GitHub, "/work/second");
    const olderModule = await new SharedMcpAccounts(() => older, () => origins, log).accessAsync(SharedMcpAccount.GitHub, "/work/second");
    origins.origin = null;
    const noOrigin = await withOrigins.accessAsync(SharedMcpAccount.GitHub, "/work/second");
    origins.origin = new RemoteAddress(null, "noldova-com/second");
    const noHost = await withOrigins.accessAsync(SharedMcpAccount.GitHub, "/work/second");
    origins.origin = new RemoteAddress("github.com", null);
    const noPath = await withOrigins.accessAsync(SharedMcpAccount.GitHub, "/work/second");
    origins.origin = new RemoteAddress("dev.azure.com", "noldova/second");
    const otherHost = await withOrigins.accessAsync(SharedMcpAccount.GitHub, "/work/second");

    Assert.areEqual(JSON.stringify(["gho_first", "gho_older", "gho_first", "gho_first", "gho_first", "gho_first"]),
      JSON.stringify([noGit.token, olderModule.token, noOrigin.token, noHost.token, noPath.token, otherHost.token]));
    Assert.areEqual(JSON.stringify(["first", "first", "first", "first", "first"]), JSON.stringify(access.asked));
    Assert.areEqual(4, origins.reads.length);
    Assert.areEqual(0, log.lines.length);
  }

  @TestMethod
  public async logsAnOriginThatCantBeReadButNotAFolderOutsideARepositoryAndAsksForTheFirstAccount(): Promise<void> {
    const access = new TwoAccounts();
    const origins = new Origins();
    const log = new RecordingLog();
    const accounts = new SharedMcpAccounts(() => access, () => origins, log);

    origins.failure = new MethodFailureException(new Failure(FailureCode.NotFound, "The folder isn't in a repository."));
    const outside = await accounts.accessAsync(SharedMcpAccount.GitHub, "/work/notes");
    const quiet = log.lines.length;
    origins.failure = new TypeError("The remote can't be read.");
    const granted = await accounts.accessAsync(SharedMcpAccount.GitHub, "/work/elsewhere");

    Assert.areEqual(JSON.stringify(["gho_first", 0, "gho_first"]), JSON.stringify([outside.token, quiet, granted.token]));
    Assert.areEqual(JSON.stringify([Resources.formatSharedMcpRemoteUnreadable("TypeError")]), JSON.stringify(log.lines));
    Assert.areEqual("TeamRun couldn't read the working folder's origin remote (TypeError), so it asks for the first GitHub account.", log.lines[0]);
  }

  @TestMethod
  public async refusesWhileTheGitHubModuleIsntOnAndFailsWithTheServicesError(): Promise<void> {
    const failing = new SharedMcpAccounts(() => new FailingAccount(), () => null, new RecordingLog());

    const inactive = await new SharedMcpAccounts(() => null, () => null, new RecordingLog()).accessAsync(SharedMcpAccount.GitHub, "/work/second");
    const error = await Assert.throwsAsync(() => failing.accessAsync(SharedMcpAccount.GitHub, null), Error);

    Assert.areEqual(Resources.formatSharedMcpAccountInactive(SharedMcpAccount.GitHub), inactive.needsSignIn);
    Assert.areEqual("The GitHub module isn't on, so TeamRun can't use its sign-in.", inactive.needsSignIn);
    Assert.areEqual("The sign-in can't be read.", error.message);
  }

  @TestMethod
  public knowsTheGitHubModulesAccessServiceAndTheGitModulesReadsByTheirMethods(): void {
    Assert.isTrue(SharedMcpAccounts.isGitHubAccess(new FailingAccount()));
    Assert.isFalse(SharedMcpAccounts.isGitHubAccess({ accessAsync: "gho_token" }));
    Assert.isFalse(SharedMcpAccounts.isGitHubAccess({}));
    Assert.isTrue(SharedMcpAccounts.isGitRepositories(new Origins()));
    Assert.isFalse(SharedMcpAccounts.isGitRepositories({ readRemoteAsync: "origin" }));
    Assert.isFalse(SharedMcpAccounts.isGitRepositories({}));
    Assert.areEqual(JSON.stringify(["git-github.access", "git.repositories", "origin", "github.com"]),
      JSON.stringify([Resources.gitHubAccessService, Resources.gitRepositoriesService, Resources.originRemote, Resources.gitHubHost]));
  }
}
