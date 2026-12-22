/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Approval, ApprovalKind, ApprovalStatus, DetailKind, MessageDetail, MessageIdParams, MessageStatus } from "@noldova/teamrun.protocol";
import type { ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../src/resources";
import { OtherChatsFeed } from "./other-chats-feed.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import type { StepsMember } from "./steps-member.fixture";
import { StepsOwner } from "./steps-owner.fixture";
import { StepsPart } from "./steps-part.fixture";
import type { StepsPointer } from "./steps-pointer.fixture";
import { StepsSpeaker } from "./steps-speaker.fixture";
import { StepsWork } from "./steps-work.fixture";
import { Wait } from "./wait.fixture";
import { WorkingGroup } from "./working-group.fixture";

export class StepsGroup {
  public static readonly now: number = 59;

  private static readonly closed: string = "[aria-expanded=false]:not([aria-haspopup], .empty-reply, .stats-button, .line-waiting, .work-waiting, :disabled, [aria-disabled=true])";
  private static readonly controls: readonly (readonly [string, string])[] = [
    ["name", ".nol-message-header .nol-message-author"], ["time", ".nol-message-header > .nol-message-time, .work-time"],
    ["Copy", ".nol-message-copy, .work-copy"], ["status", ".name-work .activity-dot, .footer-work .activity-dot, .work-dot"], ["Stop", ".cancel, .work-stop"], ["steps", ".activity-toggle, .work-open"]
  ];

  private readonly steps: Map<string, string> = new Map();
  private readonly ids: string[] = [];
  private readonly texts: string[] = [];
  private readonly minutes: number[] = [];
  private readonly works: StepsWork[] = [];
  private readonly commands: Map<number, StepsWork> = new Map();
  private readonly checks: Map<number, StepsWork> = new Map();
  private readonly asked: Approval[] = [];
  private readonly firstId: string;

  public readonly start: number;
  public readonly length: number;

  public constructor(feed: OtherChatsFeed, private readonly members: readonly StepsMember[], before: readonly StepsGroup[]) {
    const name = `g${before.length}`;
    let sequence = before.reduce((sum, t) => sum + t.length, 0);
    const own = sequence;
    let minute = 0;
    this.start = own;
    this.firstId = `m${own}`;
    let worked = 0;
    feed.own(`Next ${name}.`, 0);
    let origin = this.firstId;
    for (const [index, member] of members.entries()) {
      const step = (at: number, place: string): MessageDetail => {
        const word = `${name}r${index}s${this.steps.size}x`;
        this.steps.set(word, `${this.name}: ${place} of reply ${index + 1}`);
        return new MessageDetail(at, DetailKind.Command, `> echo ${index}\n${word}`, { tool: "Bash", toolUseId: word }, OtherChatsFeed.at(minute));
      };
      minute += member.isLate ? 20 : 1;
      sequence++;
      if (member.isUnderChat || member.isAfterWaiting)
        feed.from("Bob", `Message ${index} of ${name}.`, minute);
      else if (member.isUnderCommand) {
        feed.put(sequence, origin, [WorkingGroup.woke, step(1, "line"), new MessageDetail(2, DetailKind.Text, String.empty, null, OtherChatsFeed.at(minute))], MessageStatus.Completed, minute);
        this.commands.set(index, new StepsWork(feed, sequence, minute, worked++, false, true));
      }
      if (member.isAfterWaiting)
        feed.put(++sequence, `m${sequence - 1}`, [], MessageStatus.Pending, minute);
      if (member.isUnderChat || member.isUnderCommand || member.isAfterWaiting)
        sequence++;
      const details = [...member.isWake ? [WorkingGroup.woke] : [], ...member.hasSteps ? [step(1, "the step")] : [],
        ...member.hasText ? [new MessageDetail(3, DetailKind.Text, `Part ${index + 1} of ${name} is done.`, null, OtherChatsFeed.at(minute))] : [],
        ...member.hasError ? [new MessageDetail(4, DetailKind.Error, "The connection was lost.", null, OtherChatsFeed.at(minute))] : []];
      feed.put(sequence, member.isWake ? origin : member.answersChat ? `m${sequence - 1}` : this.firstId, details, member.status, minute, member.isOther ? "Ada" : "Lead");
      this.works.push(new StepsWork(feed, sequence, minute, worked++, member.isLive, member.hasSteps));
      origin = `m${sequence}`;
      this.ids.push(origin);
      this.texts.push(details.filter(t => [DetailKind.Text, DetailKind.Error].includes(t.kind)).map(t => t.text).join(Resources.paragraphSeparator));
      this.minutes.push(minute);
      if (member.isAsking)
        this.asked.push(new Approval(`ap-${origin}`, origin, ApprovalKind.Command, "exec", "npm publish", null, SampleData.approval.options, ApprovalStatus.Pending, null,
          OtherChatsFeed.at(minute), null));
      if (member.hasCheck) {
        feed.put(++sequence, origin, [WorkingGroup.woke], MessageStatus.Running, minute);
        this.checks.set(index, new StepsWork(feed, sequence, minute, worked++, true, false, true));
      }
    }
    this.length = sequence - own + 1;
  }

  public get name(): string {
    return this.members.map(t => t.name).join(", ");
  }

  public static async openAllAsync(feed: OtherChatsFeed, pointer: StepsPointer): Promise<void> {
    const clicked = new Set<HTMLElement>();
    for (let next = StepsGroup.closedIn(feed).toReversed(); next.length > 0; next = StepsGroup.closedIn(feed).toReversed()) {
      expect(next.filter(t => clicked.has(t)).map(t => `${t.className} stays closed`)).toEqual([]);
      next.forEach(t => clicked.add(t));
      await pointer.clickAllAsync(next);
    }
  }

  public differencesIn(feed: OtherChatsFeed, groups: readonly StepsGroup[], isLastTextOnly: boolean): readonly string[] {
    return [[this.controlsIn(feed, groups), this.expectedControls(isLastTextOnly)], [this.linesIn(feed, groups), this.expectedLines(isLastTextOnly)]]
      .filter(([shown, expected]) => shown !== expected).map(([shown, expected]) => `${this.name}: shows ${shown}, not ${expected}`);
  }

  private expectedControls(isLastTextOnly: boolean): string {
    return this.parts(isLastTextOnly).map(part => {
      const isStepMarked = !isLastTextOnly && part.members.some((t, index) => t.isRunning && t.hasSteps && (!part.isLine || index > 0));
      const status = part.members.some(t => t.isAsking) ? ["waiting status"] : isStepMarked ? [] : ["status"];
      const shown = [...part.isLine ? [] : ["name"], "time", ...part.isCopyable ? ["Copy"] : [],
        ...part.isLive || part.members.some(t => t.hasCheck) ? [...status, "Stop"] : [],
        ...part.isLine || isLastTextOnly && part.members.some(t => t.hasSteps) ? ["steps"] : []];
      return `${part.owner}: ${shown.join(", ")}`;
    }).join("; ");
  }

  private expectedLines(isLastTextOnly: boolean): string {
    return this.parts(isLastTextOnly).filter(t => t.isLine).map(({ start, end: last, lineWorkers }) => {
      const end = lineWorkers.some(t => t.isLive) ? StepsGroup.now : last;
      const worked = StepsGroup.lineWorkedFor(lineWorkers);
      const until = end === start ? String.empty : `\u2013${StepsWork.clock(end)}`;
      return `${StepsWork.clock(start)}${until} PM${worked === String.empty ? worked : `, worked for ${worked}`}`;
    }).join("; ");
  }

  private linesIn(feed: OtherChatsFeed, groups: readonly StepsGroup[]): string {
    return this.rowsIn(feed, groups).flatMap(t => [...t.querySelectorAll(".work-open")]).map(t => {
      const worked = /orked for (\S+)/.exec(Required.of(t.querySelector(".sent-toggle")).textContent)?.[1];
      const time = Required.of(t.querySelector(".work-time")).textContent.replace("\u00b7 ", String.empty).replace("\u202f", " ").trim();
      return Object.isUndefined(worked) ? time : `${time}, worked for ${worked}`;
    }).join("; ");
  }

  public expectedSpeakers(isLastTextOnly: boolean): readonly string[] {
    return this.parts(isLastTextOnly).map(part => {
      const own = part.replies.filter((_, index) => !Required.of(part.members[index]).staysInLine);
      const works = part.isLine ? part.lineWorkers : part.workers;
      return new StepsSpeaker(part.owner, own.map(t => t.id), works.filter(t => t.isLive).map(t => t.id),
        part.isCopyable ? part.textWith(Resources.paragraphSeparator) : null,
        part.isCopyable ? StepsWork.statsOf(part.workers) : [], part.isLine ? StepsGroup.lineWorkedFor(works) : null,
        part.isLine ? works.filter(t => !t.isLive && t.hasSteps).map(t => t.endedAt) : []).text;
    });
  }

  public expectedCounts(isLastTextOnly: boolean): readonly string[] {
    return this.parts(isLastTextOnly).filter(t => !t.isLine)
      .map(t => `${t.owner}: ${t.received === 0 ? String.empty : `${String(t.received)} message${t.received === 1 ? String.empty : "s"} from Bob`}`);
  }

  public get approvals(): readonly Approval[] {
    return this.asked;
  }

  public async toolsDifferAsync(feed: OtherChatsFeed, groups: readonly StepsGroup[], isLastTextOnly: boolean, pointer: StepsPointer,
    clipboard: ClipboardWriterFixture): Promise<readonly string[]> {
    const wrong: string[] = [];
    const owners = this.ownersIn(feed, groups);
    const owned = this.parts(isLastTextOnly).map((part, index) => ({ part, owner: Required.of(owners[index]) }));
    for (const { part, owner } of owned.filter(t => !t.part.isLine))
      wrong.push(...StepsGroup.difference(part.owner, `${owner.time}, ${owner.work}`, `${StepsWork.clock(part.start)} PM, ${part.workTextAt(StepsGroup.now)}`));
    const copyable = owned.filter(t => t.part.isCopyable);
    const copied = clipboard.texts.length;
    for (const [index, { part, owner }] of copyable.entries()) {
      await pointer.clickAsync(owner.button(".nol-message-copy, .work-copy"));
      await Wait.until(() => expect(clipboard.texts).toHaveLength(copied + index + 1));
      wrong.push(...StepsGroup.difference(part.owner, Required.of(clipboard.texts[copied + index]), part.textWith(Resources.paragraphSeparator)));
      await pointer.clickAsync(owner.button(".stats-button, .work-stats"));
      await Wait.until(() => expect(document.querySelectorAll("nol-teamrun-reply-stats")).toHaveLength(1));
      const stats = [...document.querySelectorAll("nol-teamrun-reply-stats .stats-row")]
        .map(t => [...t.children].map(u => u.textContent.replace("\u202f", " ").trim()).join(": "));
      wrong.push(...StepsGroup.difference(part.owner, stats.join(", "), StepsWork.statsOf(part.workers).join(", ")));
      await pointer.closeAsync("nol-teamrun-reply-stats");
    }
    expect(clipboard.texts).toHaveLength(copied + copyable.length);
    return wrong;
  }

  public async stopsDifferAsync(feed: OtherChatsFeed, groups: readonly StepsGroup[], isLastTextOnly: boolean,
    pointer: StepsPointer): Promise<readonly string[]> {
    const running = this.parts(isLastTextOnly).filter(t => t.workers.some(u => u.isLive));
    const owners = this.ownersIn(feed, groups).filter(t => t.stops);
    const wrong = [...StepsGroup.difference(this.name, owners.map(t => t.name).join(", "), running.map(t => t.owner).join(", "))];
    if (wrong.length > 0)
      return wrong;
    for (const [index, part] of running.entries()) {
      const stopped = StepsGroup.stoppedIn(feed).length;
      await pointer.clickAsync(Required.of(owners[index]).button(".cancel, .work-stop"));
      wrong.push(...StepsGroup.difference(part.owner, StepsGroup.stoppedIn(feed).slice(stopped).join(", "),
        part.workers.filter(t => t.isLive).map(t => t.id).join(", ")));
    }
    return wrong;
  }

  private static lineWorkedFor(works: readonly StepsWork[]): string {
    return works.some(t => t.isLive) ? String.empty : StepsWork.workedFor(works);
  }

  private static stoppedIn(feed: OtherChatsFeed): readonly string[] {
    return feed.context.requests.filter(t => t.method === "teamrun.messageCancel").map(t => MessageIdParams.fromJson(t.parameters).messageId);
  }

  private static difference(owner: string, shown: string, expected: string): readonly string[] {
    return shown === expected ? [] : [`${owner}: ${shown}, not ${expected}`];
  }

  private controlsIn(feed: OtherChatsFeed, groups: readonly StepsGroup[]): string {
    return this.ownersIn(feed, groups).map(t => t.text).join("; ");
  }

  private ownersIn(feed: OtherChatsFeed, groups: readonly StepsGroup[]): readonly StepsOwner[] {
    const rows = this.rowsIn(feed, groups);
    const owners = rows.flatMap(t => [...t.matches("nol-teamrun-work-line, nol-teamrun-history-message") ? [t] : [],
      ...t.querySelectorAll<HTMLElement>("nol-teamrun-work-line, nol-teamrun-history-message")]);
    return owners.flatMap((owner, index) => {
      if (owner.classList.contains("from-person"))
        return [];
      const next = owners.slice(index).find(t => !Object.isUndefined(t.dataset["messageId"]))?.dataset["messageId"];
      const shown = StepsGroup.controls.flatMap(([control, selector]) => [...owner.querySelectorAll(selector)]
        .filter(t => t.checkVisibility({ visibilityProperty: true }))
        .map(t => control === "status" && t.classList.contains("waiting") ? `waiting ${control}` : control));
      const name = `${owner.matches("nol-teamrun-work-line") ? "line above " : String.empty}${next ?? "the end"}`;
      return shown.length === 0 ? [] : [new StepsOwner(name, owner, shown)];
    });
  }

  public unreachedIn(feed: OtherChatsFeed, groups: readonly StepsGroup[]): readonly string[] {
    const shown = this.rowsIn(feed, groups).map(t => StepsGroup.bodiesOf(t)).join(" ");
    return [...this.steps].filter(([word]) => !shown.includes(word)).map(([, place]) => place);
  }

  private parts(isLastTextOnly: boolean): readonly StepsPart[] {
    const parts: StepsPart[] = [];
    for (const [index, member] of this.members.entries()) {
      const id = Required.of(this.ids[index]);
      const minute = Required.of(this.minutes[index]);
      const before = this.members[index - 1];
      const command = this.commands.get(index) ?? null;
      const isFolded = isLastTextOnly && !Object.isUndefined(before) && !member.staysInLine
        && (member.isUnderCommand ? !member.isLate && !before.isOther : !member.keepsName(before));
      const named = (): StepsPart => Required.of(isLastTextOnly && !member.staysInLine ? parts.findLast(t => !t.isLine) : parts.at(-1));
      if (isLastTextOnly && member.isUnderChat && !member.staysInLine && !Object.isUndefined(before) && !member.keepsName(before))
        named().received++;
      if ((member.isUnderChat || member.isUnderCommand || member.staysInLine) && !isFolded)
        parts.push(new StepsPart(`line above ${member.staysInLine ? "the end" : id}`, minute, true, command));
      else if (!Object.isNull(command))
        named().workers.push(command);
      if (!member.staysInLine && member.keepsName(before))
        parts.push(new StepsPart(id, minute, false));
      named().add(member, minute, Required.of(this.texts[index]), Required.of(this.works[index]), this.checks.get(index) ?? null);
    }
    return parts;
  }

  private static closedIn(feed: OtherChatsFeed): readonly HTMLElement[] {
    return feed.all(StepsGroup.closed).filter(t => t.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  }

  private static bodiesOf(row: HTMLElement): string {
    const texts: string[] = [];
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); !Object.isNull(node); node = walker.nextNode()) {
      const { parentElement } = node;
      if (parentElement?.closest("button") === null && parentElement.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
        texts.push(node.textContent ?? String.empty);
    }
    return texts.join(String.empty);
  }

  private rowsIn(feed: OtherChatsFeed, groups: readonly StepsGroup[]): readonly HTMLElement[] {
    const rows = feed.all(".nol-virtual-list-row");
    const startOf = (group: StepsGroup | undefined): number => Object.isUndefined(group) ? rows.length
      : rows.findIndex(t => !Object.isNull(t.querySelector(`[data-message-id=${group.firstId}]`)) || t.matches(`[data-message-id=${group.firstId}]`));
    return rows.slice(startOf(this), startOf(groups[groups.indexOf(this) + 1]));
  }
}
