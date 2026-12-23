/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { readFileSync } from "node:fs";
import { PassThrough } from "node:stream";

import type { SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AgentSdkQueryFactory, type IClaudeQuery, NodeProcessStarter, ProcessOrigin, ProcessSecret, ProcessTerminator,
  StartedProcess } from "@noldova/teamrun.providers";

import { ClaudeTestHost } from "../../fixtures/claude-test-host.fixture.js";
import { GivenProcessStarter } from "../../fixtures/given-process-starter.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { WatchingProcessStarter } from "../../fixtures/watching-process-starter.fixture.js";

@TestClass
export class AgentSdkQueryFactoryTests {
  @TestMethod
  public async startsARealQueryThatFailsWithoutAnExecutable(): Promise<void> {
    using directory = new TemporaryDirectory();
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 10_000);
    const query = new AgentSdkQueryFactory(new NodeProcessStarter(new ProcessTerminator(process.platform))).start("hello", {
      cwd: directory.path,
      env: { PATH: process.env["PATH"] ?? "" },
      pathToClaudeCodeExecutable: directory.resolve("no-such-claude.exe"),
      abortController: abort,
      settingSources: [],
      strictMcpConfig: true,
      mcpServers: {}
    }, new ProcessOrigin("claude", null), null);

    try {
      await Assert.throwsAsync(() => AgentSdkQueryFactoryTests.drain(query), Error);
    }
    finally {
      clearTimeout(timer);
      query.close();
    }
  }

  @TestMethod
  public async startsClaudeCodeThroughTheStarterWithItsErrorOutputInTheStderrOption(): Promise<void> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 10_000);
    const errors: string[] = [];
    const closed = Promise.withResolvers<void>();
    const starter = new WatchingProcessStarter((_command, started) => started.once("close", () => closed.resolve()));
    const origin = new ProcessOrigin("claude", "acc-1");
    const secret = new ProcessSecret("sk-test");
    const query = new AgentSdkQueryFactory(starter).start("hello", {
      env: { ...process.env },
      pathToClaudeCodeExecutable: ClaudeTestHost.FAKE_CLAUDE_PATH,
      abortController: abort,
      settingSources: [],
      strictMcpConfig: true,
      mcpServers: {},
      stderr: (data: string) => errors.push(data)
    }, origin, secret);

    try {
      await Assert.throwsAsync(() => AgentSdkQueryFactoryTests.drain(query), Error);
    }
    finally {
      clearTimeout(timer);
      query.close();
    }
    await closed.promise;

    Assert.isTrue(errors.join("").includes("The fake only knows --version and auth status."), errors.join(""));
    Assert.areEqual(origin, starter.started[0]?.origin);
    Assert.areEqual(secret, starter.started[0]?.secret);
    Assert.isInstanceOf(starter.signals[0], AbortSignal);
  }

  @TestMethod
  public async handsTheSettingsToClaudeCodeOnItsCommandLineWhichEveryVersionReads(): Promise<void> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 10_000);
    const starter = new WatchingProcessStarter(() => undefined);
    const query = new AgentSdkQueryFactory(starter).start("hello", {
      env: { ...process.env },
      pathToClaudeCodeExecutable: ClaudeTestHost.FAKE_CLAUDE_PATH,
      abortController: abort,
      settingSources: [],
      strictMcpConfig: true,
      mcpServers: {},
      settings: { fastMode: true }
    }, new ProcessOrigin("claude", null), null);

    try {
      await Assert.throwsAsync(() => AgentSdkQueryFactoryTests.drain(query), Error);
    }
    finally {
      clearTimeout(timer);
      query.close();
    }

    const sent = starter.started[0]?.arguments ?? [];
    Assert.isTrue(/ --settings[= ]\{"fastMode":true\}/.test(sent.join(" ")), sent.join(" "));
    Assert.isFalse(sent.includes("--await-initialize"), sent.join(" "));
  }

  @TestMethod
  public async passesOnTheErrorOutputThatComesAfterTheQueryHasFailed(): Promise<void> {
    const errors: string[] = [];
    const started = new StartedProcess();
    const output = new PassThrough();
    const errorOutput = new PassThrough();
    const closed = Promise.withResolvers<void>();
    started.once("close", () => closed.resolve());
    const query = new AgentSdkQueryFactory(new GivenProcessStarter(started)).start("hello", {
      pathToClaudeCodeExecutable: ClaudeTestHost.FAKE_CLAUDE_PATH,
      settingSources: [],
      stderr: (data: string) => errors.push(data)
    }, new ProcessOrigin("claude", null), null);

    const failed = Assert.throwsAsync(() => AgentSdkQueryFactoryTests.drain(query), Error);
    await once(started.stdin, "readable");
    started.listen(output, errorOutput);
    started.fail(new Error("The secret was not delivered."));
    await failed;
    query.close();
    const atFailure = errors.join("");
    const ended = once(errorOutput, "end");
    output.end();
    errorOutput.end("The last line.");
    await ended;
    started.end(2, null);
    await closed.promise;

    Assert.areEqual("", atFailure);
    Assert.areEqual("The last line.", errors.join(""));
  }

  @TestMethod
  public async sendsTheServersItSetsOverClaudeCodesStandardInputAndNeverOnItsCommandLineOrInItsEnvironment(): Promise<void> {
    using directory = new TemporaryDirectory();
    const received = directory.resolve("stdin.jsonl");
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 10_000);
    const starter = new WatchingProcessStarter(() => undefined);
    const closed = Promise.withResolvers<void>();
    const prompt: AsyncIterable<SDKUserMessage> = {
      [Symbol.asyncIterator]: () => ({ next: () => closed.promise.then(() => ({ done: true as const, value: undefined })) })
    };
    const query = new AgentSdkQueryFactory(starter).start(prompt, {
      env: { ...process.env, TEAMRUN_FAKE_CLAUDE_TURN: "control", TEAMRUN_FAKE_CLAUDE_STDIN: received },
      pathToClaudeCodeExecutable: ClaudeTestHost.FAKE_CLAUDE_PATH,
      abortController: abort,
      settingSources: [],
      strictMcpConfig: true,
      mcpServers: {}
    }, new ProcessOrigin("claude", null), null);
    const token = "stdin-only-token-4711";

    let added: string[];
    try {
      added = (await query.setMcpServers({ teamrun: { type: "http", url: "http://127.0.0.1:4711/mcp", headers: { Authorization: `Bearer ${token}` } } })).added;
    }
    finally {
      closed.resolve();
      clearTimeout(timer);
      query.close();
    }

    const sent = readFileSync(received, "utf8");
    Assert.areEqual("teamrun", added.join(","));
    Assert.isTrue(sent.includes("\"subtype\":\"mcp_set_servers\"") && sent.includes(`Bearer ${token}`), sent);
    const [started] = starter.started;
    const [environment] = starter.environments;
    Assert.isDefined(started);
    Assert.isDefined(environment);
    Assert.isFalse(started.arguments.some(t => t.includes(token)), started.arguments.join(" "));
    Assert.isFalse(Object.values(environment).some(t => t?.includes(token) === true));
  }

  private static async drain(query: IClaudeQuery): Promise<number> {
    let count = 0;
    for await (const message of query)
      count += message.type.length;

    return count;
  }
}
