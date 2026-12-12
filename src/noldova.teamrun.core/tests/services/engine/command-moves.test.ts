/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MovableCommand, Resources, TurnDetail } from "@noldova/teamrun.core";
import { ServiceException } from "@noldova/teamrun.services";
import {
  ChatSessionResetParams, CommandMoveParams, CommandMoveResult, DepartmentCreateParams, DepartmentMemberSetParams, DetailKind, ErrorCode, Harness,
  Message, MessageIdParams, MessageListParams, MessageSendParams,
  MethodName, OrganizationParent, ReportCommandMoveParams, Request, RequestedSettings, type Response, SenderEnvironment, type Teammate, TeammateCreateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class CommandMovesTests {
  @TestMethod
  public async movesACommandOfARunningReplyForThePersonAndRefusesAnEndedOrUnknownReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const bob = await CommandMovesTests.teammateAsync(host, "Bob");
    const moves: string[] = [];
    const moved: Message[] = [];
    host.adapter.holdTurn = async () => {
      const listener = host.adapter.lastListener;
      await listener?.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolUseId: "tu1" }, "command-1"));
      listener?.onCommandMovable?.(new MovableCommand("tu1", () => {
        moves.push("tu1");
        return Promise.resolve(true);
      }));
      const reply = await CommandMovesTests.replyOfAsync(host, chat.id, bob);
      if (!Object.isUndefined(reply))
        moved.push(Message.fromJson((await CommandMovesTests.dispatchAsync(host, MethodName.MessageCommandMove,
          new CommandMoveParams(reply.id, reply.details.findIndex(t => t.text === "npm test")).toJson())).payload));
    };

    await CommandMovesTests.askAsync(host, chat.id, "@Bob run the tests", bob);
    const replyId = (await CommandMovesTests.replyOfAsync(host, chat.id, bob))?.id ?? "missing";
    const ended = await CommandMovesTests.dispatchAsync(host, MethodName.MessageCommandMove, new CommandMoveParams(replyId, 0).toJson());
    const unknown = await CommandMovesTests.dispatchAsync(host, MethodName.MessageCommandMove, new CommandMoveParams("gone", 0).toJson());

    Assert.areEqual("tu1", moves.join(","));
    Assert.isTrue(moved[0]?.details.some(t => t.text === Resources.formatCommandMoved(null)) === true);
    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.formatReplyNotRunning(replyId)}`, `${ended.info?.name} ${ended.info?.message}`);
    Assert.areEqual(ErrorCode.NotFound, unknown.info?.name);
  }

  @TestMethod
  public async letsAManagerMoveItsDirectReportsCommandsNamingItAndRefusesAnotherTeammateAChatWithoutItsReplyAndAnEndedTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const own = await host.createChatAsync();
    const work = await host.createChatAsync();
    const alice = await CommandMovesTests.teammateAsync(host, "Alice");
    const bob = await CommandMovesTests.teammateAsync(host, "Bob");
    const carol = await CommandMovesTests.teammateAsync(host, "Carol");
    const devs = await host.organization.createAsync(new DepartmentCreateParams(Resources.defaultOrganizationId, "DEVS", await host.typeAsync(),
      OrganizationParent.person, alice.id));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(Resources.defaultOrganizationId, bob.id, devs.id));
    const offered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const refusals: (string | undefined)[] = [];
    const moved: CommandMoveResult[] = [];
    const tokens: string[] = [];
    host.adapter.holdTurn = async request => {
      if (request.instructions?.startsWith("Bob") === true) {
        const listener = host.adapter.lastListener;
        await listener?.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { toolUseId: "tu1" }, "command-1"));
        listener?.onCommandMovable?.(new MovableCommand("tu1", () => Promise.resolve(true)));
        offered.resolve();
        await release.promise;
        return;
      }
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      if (!request.prompt.includes("check on Bob")) {
        refusals.push((await CommandMovesTests.dispatchAsync(host, MethodName.ReportCommandMove, new ReportCommandMoveParams(token, bob.id, work.id).toJson()))
          .info?.name);
        return;
      }
      tokens.push(token);
      moved.push(CommandMoveResult.fromJson((await CommandMovesTests.dispatchAsync(host, MethodName.ReportCommandMove,
        new ReportCommandMoveParams(token, bob.id, work.id).toJson())).payload));
      for (const params of [new ReportCommandMoveParams(token, carol.id, work.id), new ReportCommandMoveParams(token, bob.id, own.id),
        new ReportCommandMoveParams(token, bob.id, "gone")])
        refusals.push((await CommandMovesTests.dispatchAsync(host, MethodName.ReportCommandMove, params.toJson())).info?.name);
      release.resolve();
    };

    await host.engine.sendAsync(new MessageSendParams(work.id, "@Bob run the tests", null, null, [], [bob.id]));
    await offered.promise;
    await CommandMovesTests.askAsync(host, own.id, "@Alice check on Bob", alice);
    await host.engine.sendAsync(new MessageSendParams((await host.createChatAsync()).id, "anyone there?", new RequestedSettings("fake", null, null),
      (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const ended = await CommandMovesTests.dispatchAsync(host, MethodName.ReportCommandMove,
      new ReportCommandMoveParams(tokens[0] ?? "ended", bob.id, work.id).toJson());

    const reply = await CommandMovesTests.replyOfAsync(host, work.id, bob);

    Assert.areEqual(JSON.stringify({ moved: ["npm test"], ended: [], failed: [], skipped: [], unrecorded: [], interrupted: false }),
      JSON.stringify(moved[0]?.toJson()));
    Assert.isTrue(reply?.details.some(t => t.text === Resources.formatCommandMoved("Alice")) === true);
    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.Conflict, ErrorCode.NotFound, ErrorCode.InvalidParams].join(","), refusals.join(","));
    Assert.areEqual(ErrorCode.Unauthorized, ended.info?.name);
  }

  @TestMethod
  public async checksTheManagersTurnAndItsReportAgainBeforeEachMoveOfABatch(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const own = await host.createChatAsync();
    const work = await host.createChatAsync();
    const alice = await CommandMovesTests.teammateAsync(host, "Alice");
    const bob = await CommandMovesTests.teammateAsync(host, "Bob");
    const carol = await CommandMovesTests.teammateAsync(host, "Carol");
    const type = await host.typeAsync();
    const devs = await host.organization.createAsync(new DepartmentCreateParams(Resources.defaultOrganizationId, "DEVS", type, OrganizationParent.person,
      alice.id));
    const qa = await host.organization.createAsync(new DepartmentCreateParams(Resources.defaultOrganizationId, "QA", type, OrganizationParent.person,
      carol.id));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(Resources.defaultOrganizationId, bob.id, devs.id));
    const offered = Promise.withResolvers<void>();
    const entered = Promise.withResolvers<void>();
    const held = Promise.withResolvers<boolean>();
    const release = Promise.withResolvers<void>();
    const moves: string[] = [];
    const batches: Promise<string>[] = [];
    const tokens: string[] = [];
    host.adapter.holdTurn = async request => {
      if (request.instructions?.startsWith("Bob") === true) {
        const listener = host.adapter.lastListener;
        for (const id of ["tu1", "tu2", "tu3"])
          await listener?.onDetailAsync(new TurnDetail(DetailKind.Command, `npm run ${id}`, { toolUseId: id }, `command-${id}`));
        listener?.onCommandMovable?.(new MovableCommand("tu1", () => {
          moves.push("tu1");
          entered.resolve();
          return held.promise;
        }));
        listener?.onCommandMovable?.(new MovableCommand("tu2", async () => {
          moves.push("tu2");
          await host.organization.setMemberAsync(new DepartmentMemberSetParams(Resources.defaultOrganizationId, bob.id, qa.id));
          return true;
        }));
        listener?.onCommandMovable?.(new MovableCommand("tu3", () => {
          moves.push("tu3");
          return Promise.resolve(true);
        }));
        offered.resolve();
        await release.promise;
        return;
      }
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      tokens.push(token);
      batches.push(host.engine.moveReportCommandsAsync(new ReportCommandMoveParams(token, bob.id, work.id))
        .then(t => JSON.stringify(t.toJson()), (error: unknown) => error instanceof ServiceException ? error.info.name : String(error)));
      if (request.prompt.includes("check on Bob"))
        await entered.promise;
      else
        await batches[1];
    };

    await host.engine.sendAsync(new MessageSendParams(work.id, "@Bob run the tests", null, null, [], [bob.id]));
    await offered.promise;
    await host.engine.sendAsync(new MessageSendParams(own.id, "@Alice check on Bob", null, null, [], [alice.id]));
    await host.until("Alice's turn ends", async () => {
      const [token] = tokens;
      return !Object.isUndefined(token) && (await CommandMovesTests.dispatchAsync(host, MethodName.ChatSessionReset,
        new ChatSessionResetParams(work.id, null, token).toJson())).info?.name === ErrorCode.Unauthorized;
    });
    held.resolve(true);
    const stopped = await batches[0];
    await host.engine.sendAsync(new MessageSendParams((await host.createChatAsync()).id, "@Alice move Bob's commands", null, null, [], [alice.id]));
    await host.until("Alice's second batch ends", () => batches.length === 2);
    const reassigned = await batches[1];
    release.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual([CommandMovesTests.interrupted("npm run tu1"), CommandMovesTests.interrupted("npm run tu2")].join(), `${stopped},${reassigned}`);
    Assert.areEqual("tu1,tu2", moves.join(","));
  }

  @TestMethod
  public async stopsTheBatchOfAManagerStoppedWhileItsFirstMoveWaitsKeepingThatMove(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const own = await host.createChatAsync();
    const work = await host.createChatAsync();
    const alice = await CommandMovesTests.teammateAsync(host, "Alice");
    const bob = await CommandMovesTests.teammateAsync(host, "Bob");
    const devs = await host.organization.createAsync(new DepartmentCreateParams(Resources.defaultOrganizationId, "DEVS", await host.typeAsync(),
      OrganizationParent.person, alice.id));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(Resources.defaultOrganizationId, bob.id, devs.id));
    const offered = Promise.withResolvers<void>();
    const entered = Promise.withResolvers<void>();
    const aborted = Promise.withResolvers<void>();
    const held = Promise.withResolvers<boolean>();
    const release = Promise.withResolvers<void>();
    const moves: string[] = [];
    const results: string[] = [];
    host.adapter.holdTurn = async (request, signal) => {
      if (request.instructions?.startsWith("Bob") === true) {
        const listener = host.adapter.lastListener;
        for (const id of ["tu1", "tu2"])
          await listener?.onDetailAsync(new TurnDetail(DetailKind.Command, `npm run ${id}`, { toolUseId: id }, `command-${id}`));
        listener?.onCommandMovable?.(new MovableCommand("tu1", () => {
          moves.push("tu1");
          entered.resolve();
          return held.promise;
        }));
        listener?.onCommandMovable?.(new MovableCommand("tu2", () => {
          moves.push("tu2");
          return Promise.resolve(true);
        }));
        offered.resolve();
        await release.promise;
        return;
      }
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      signal.addEventListener("abort", () => aborted.resolve());
      results.push(JSON.stringify((await host.engine.moveReportCommandsAsync(new ReportCommandMoveParams(token, bob.id, work.id))).toJson()));
    };

    await host.engine.sendAsync(new MessageSendParams(work.id, "@Bob run the tests", null, null, [], [bob.id]));
    await offered.promise;
    await host.engine.sendAsync(new MessageSendParams(own.id, "@Alice check on Bob", null, null, [], [alice.id]));
    await entered.promise;
    const manager = await CommandMovesTests.replyOfAsync(host, own.id, alice);
    Assert.isDefined(manager, "Alice has no reply to stop.");
    const stopping = host.engine.cancelAsync(new MessageIdParams(manager.id));
    await aborted.promise;
    held.resolve(true);
    await stopping;
    release.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(CommandMovesTests.interrupted("npm run tu1"), results.join());
    Assert.areEqual("tu1", moves.join(","));
  }

  private static interrupted(moved: string): string {
    return JSON.stringify({ moved: [moved], ended: [], failed: [], skipped: [], unrecorded: [], interrupted: true });
  }

  private static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, (await host.providerOfAsync()).id, Harness.Provider, null, null));
  }

  private static async askAsync(host: CoreHost, chatId: string, text: string, teammate: Teammate): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chatId, text, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
  }

  private static async replyOfAsync(host: CoreHost, chatId: string, teammate: Teammate): Promise<Message | undefined> {
    return (await host.messages.listAsync(new MessageListParams(chatId, null))).find(t => t.teammateId === teammate.id);
  }

  private static async dispatchAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<Response> {
    return await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
  }
}
