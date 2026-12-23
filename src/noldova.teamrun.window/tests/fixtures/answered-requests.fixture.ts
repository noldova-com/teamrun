/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import {
  Approval, ApprovalKind, ApprovalListParams, ApprovalOption, ApprovalOutcome, ApprovalQuestion, type ApprovalRefusal, ApprovalScope, ApprovalStatus, Chat, ChatListParams,
  Department, EventName, Harness, MethodName, type Organization, OrganizationChat, OrganizationParent, Resources as ProtocolResources, Teammate, TeammatePlacement
} from "@noldova/teamrun.protocol";

import { OtherChatsFeed } from "./other-chats-feed.fixture";
import { SampleData } from "./sample-data.fixture";
import { Resources } from "../../src/resources";

export class AnsweredRequests {
  public static readonly lead: string = "Lead";
  public static readonly names: readonly string[] = ["Ann", "Bob", "Cleo", "Dan"];
  private static readonly options: readonly ApprovalOption[] = [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
    new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)];
  private readonly approvals: Map<string, Approval> = new Map();

  public readonly feed: OtherChatsFeed;

  public constructor(width: string = "900px", renamed: readonly string[] = []) {
    this.feed = new OtherChatsFeed(width);
    const chats = AnsweredRequests.names.map(t => AnsweredRequests.chatOf(t, renamed.includes(t) ? `${t}'s desk` : null));
    this.feed.context
      .answer(MethodName.ChatList, t => (ChatListParams.fromJson(t).projectId === SampleData.project.id ? [SampleData.conversation] : chats).map(u => u.toJson()))
      .answer(MethodName.OrganizationList, () => [AnsweredRequests.organization().toJson()])
      .answer(MethodName.TeammateList, () => [AnsweredRequests.lead, ...AnsweredRequests.names]
        .map(t => new Teammate(t.toLowerCase(), t, null, "a1", Harness.Provider, null, null, "t", "t").toJson()))
      .answer(MethodName.ApprovalListPending, () => [...this.approvals.values()].filter(t => t.status === ApprovalStatus.Pending).map(t => t.toJson()))
      .answer(MethodName.ApprovalList, t => this.repliesOf(ApprovalListParams.fromJson(t).messageId));
  }

  public static chatIdOf(name: string): string {
    return `org-${name.toLowerCase()}`;
  }

  public static command(id: string, command: string, minute: number): Approval {
    return new Approval(id, `r-${id.split("-")[0]}`, ApprovalKind.Command, "commandExecution", command, { command, cwd: "/work/trails" }, AnsweredRequests.options,
      ApprovalStatus.Pending, null, OtherChatsFeed.at(minute), null, [], null, true);
  }

  public static question(id: string, text: string, minute: number): Approval {
    return new Approval(id, `r-${id.split("-")[0]}`, ApprovalKind.Question, "AskUserQuestion", text, null,
      [new ApprovalOption(Resources.answerOptionId, "Answer", ApprovalOutcome.Approved, ApprovalScope.Once),
        new ApprovalOption(Resources.skipOptionId, "Skip", ApprovalOutcome.Denied, ApprovalScope.Once)],
      ApprovalStatus.Pending, null, OtherChatsFeed.at(minute), null, [new ApprovalQuestion("name", "Name", text, [], false, true, false)]);
  }

  public static typed(id: string, terminalId: string, minute: number): Approval {
    const tool = "mcp__teamrun__terminal_write";
    return new Approval(id, `r-${id.split("-")[0]}`, ApprovalKind.Tool, tool, tool, { tool, input: { terminal_id: terminalId, keys: ProtocolResources.maskedText } },
      AnsweredRequests.options, ApprovalStatus.Pending, null, OtherChatsFeed.at(minute), null).withDecision("allow", OtherChatsFeed.at(minute + 1));
  }

  public static allowed(id: string, command: string, minute: number): Approval {
    return AnsweredRequests.command(id, command, minute).withDecision("allow", OtherChatsFeed.at(minute + 1));
  }

  public static denied(id: string, command: string, minute: number): Approval {
    return AnsweredRequests.command(id, command, minute).withDecision("deny", OtherChatsFeed.at(minute + 1));
  }

  public static refused(id: string, command: string, minute: number, refusal: ApprovalRefusal, optionId: string | null = null): Approval {
    return AnsweredRequests.command(id, command, minute).withRefusal(optionId, OtherChatsFeed.at(minute + 1), refusal);
  }

  public from(name: string, text: string, minute: number): this {
    this.feed.from(name, text, minute, AnsweredRequests.chatIdOf(name));
    return this;
  }

  public asks(name: string, minute: number, ...approvals: readonly Approval[]): this {
    approvals.forEach(t => this.approvals.set(t.id, t));
    this.feed.noted("wentAhead", `${name} waits.`, minute, { chatId: AnsweredRequests.chatIdOf(name), messageId: approvals[0]?.messageId ?? "r-none", teammateName: name });
    return this;
  }

  public change(approval: Approval): void {
    this.approvals.set(approval.id, approval);
    this.feed.context.emit(EventName.ApprovalUpdated, approval.toJson());
  }

  public heads(): readonly string[] {
    return this.feed.shownTexts("nol-teamrun-work-line .work-open .sent-toggle").map(t => t.replaceAll(/\s+/gu, " "));
  }

  public order(): readonly string[] {
    return this.feed.rows().map(t => t.split(" | ")).map(t => (t.length > 2 ? t.at(-1) : t[0]) ?? "nothing").map(t => t.replaceAll(/\s+/gu, " "));
  }

  public opened(): readonly (readonly string[])[] {
    return this.feed.all("nol-teamrun-work-line").map(t => [...t.querySelectorAll(".work-entry")].map(u => u.textContent.replaceAll(/\s+/gu, " ")));
  }

  public rows(): readonly string[] {
    return this.feed.shownTexts("nol-teamrun-request-line").map(t => t.replaceAll(/\s+/gu, " "));
  }

  private static organization(): Organization {
    return SampleData.organizationOf([new Department("d1", "Operations", "department", OrganizationParent.person, null, 0, "c", "u")],
      AnsweredRequests.names.map((t, index) => new TeammatePlacement(t.toLowerCase(), OrganizationParent.department("d1"), index)));
  }

  private static chatOf(name: string, title: string | null): Chat {
    return new Chat(AnsweredRequests.chatIdOf(name), null, title ?? `Organization · ${name}`, SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [],
      false, title !== null, null, new OrganizationChat(ProtocolResources.defaultOrganizationId, name.toLowerCase()));
  }

  private repliesOf(messageId: string | null): JsonObject[] {
    return [...this.approvals.values()].filter(t => t.messageId === messageId).map(t => t.toJson());
  }
}
