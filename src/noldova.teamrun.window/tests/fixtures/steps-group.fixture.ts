/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Approval, ApprovalKind, ApprovalStatus, DetailKind, MessageDetail, MessageIdParams, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import type { ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";
import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";

import { Resources } from "../../src/resources";
import { OtherChatsFeed } from "./other-chats-feed.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import type { StepsMember } from "./steps-member.fixture";
import { StepsPart } from "./steps-part.fixture";
import { Wait } from "./wait.fixture";
import { WorkingGroup } from "./working-group.fixture";

export class StepsGroup {
  private static readonly closed: string = "[aria-expanded=false]:not([aria-haspopup], .empty-reply, .stats-button, .line-waiting, .work-waiting, :disabled, [aria-disabled=true])";
  private static readonly controls: readonly (readonly [string, string])[] = [
    ["name", ".nol-message-header .nol-message-author"], ["time", ".nol-message-header > .nol-message-time, .work-time"],
    ["Copy", ".nol-message-copy, .work-copy"], ["status", ".name-work .activity-dot, .footer-work .activity-dot, .work-dot"], ["Stop", ".cancel, .work-stop"], ["steps", ".activity-toggle, .work-open"]
  ];

  private readonly steps: Map<string, string> = new Map();
  private readonly ids: string[] = [];
  private readonly texts: string[] = [];
  private readonly minutes: number[] = [];
  private readonly live: string[] = [];
  private readonly asked: Approval[] = [];
  private readonly firstId: string;

  public readonly length: number;

  public constructor(feed: OtherChatsFeed, private readonly members: readonly StepsMember[], before: readonly StepsGroup[]) {
    const name = `g${before.length}`;
    let sequence = before.reduce((sum, t) => sum + t.length, 0);
    const own = sequence;
    let minute = 0;
    this.firstId = `m${own}`;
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
      else if (member.isUnderCommand)
        feed.put(sequence, origin, [WorkingGroup.woke, step(1, "line"), new MessageDetail(2, DetailKind.Text, String.empty, null, OtherChatsFeed.at(minute))], MessageStatus.Completed, minute);
      if (member.isAfterWaiting)
        feed.put(++sequence, `m${sequence - 1}`, [], MessageStatus.Pending, minute);
      if (member.isUnderChat || member.isUnderCommand || member.isAfterWaiting)
        sequence++;
      const details = [...member.isWake ? [WorkingGroup.woke] : [], ...member.hasSteps ? [step(1, "the step")] : [],
        ...member.hasText ? [new MessageDetail(3, DetailKind.Text, `Part ${index + 1} of ${name} is done.`, null, OtherChatsFeed.at(minute))] : [],
        ...member.hasError ? [new MessageDetail(4, DetailKind.Error, "The connection was lost.", null, OtherChatsFeed.at(minute))] : []];
      feed.put(sequence, member.isWake ? origin : member.answersChat ? `m${sequence - 1}` : this.firstId, details, member.status, minute, member.isOther ? "Ada" : "Lead");
      origin = `m${sequence}`;
      this.ids.push(origin);
      this.texts.push(details.filter(t => [DetailKind.Text, DetailKind.Error].includes(t.kind)).map(t => t.text).join(Resources.paragraphSeparator));
      this.minutes.push(minute);
      if (member.isLive)
        this.live.push(origin);
      if (member.isAsking)
        this.asked.push(new Approval(`ap-${origin}`, origin, ApprovalKind.Command, "exec", "npm publish", null, SampleData.approval.options, ApprovalStatus.Pending, null,
          OtherChatsFeed.at(minute), null));
      if (member.hasCheck) {
        feed.put(++sequence, origin, [WorkingGroup.woke], MessageStatus.Running, minute);
        this.live.push(`m${sequence}`);
      }
    }
    this.length = sequence - own + 1;
  }

  public get name(): string {
    return this.members.map(t => t.name).join(", ");
  }

  public static async openAllAsync(feed: OtherChatsFeed): Promise<void> {
    const hits: (Element | null)[] = [];
    const note = (event: Event): void => void hits.push(event.target instanceof Element ? event.target.closest("button") : null);
    document.addEventListener("click", note, true);
    try {
      for (let next = StepsGroup.closedIn(feed).toReversed(); next.length > 0; next = StepsGroup.closedIn(feed).toReversed()) {
        hits.length = 0;
        await Promise.all(next.map(t => t.getBoundingClientRect()).flatMap(t => StepsGroup.click(t)));
        await feed.view.settleAsync();
        expect(hits.map((t, index) => t === next[index] ? "its own control" : `${t?.className ?? "no button"}, not ${next[index]?.className ?? "nothing"}`))
          .toEqual(next.map(() => "its own control"));
      }
    }
    finally {
      document.removeEventListener("click", note, true);
    }
  }

  public differencesIn(feed: OtherChatsFeed, groups: readonly StepsGroup[], isLastTextOnly: boolean): readonly string[] {
    return [[this.controlsIn(feed, groups), this.expectedControls(isLastTextOnly)], [this.linesIn(feed, groups), this.expectedLines(isLastTextOnly)]]
      .filter(([shown, expected]) => shown !== expected).map(([shown, expected]) => `${this.name}: shows ${shown}, not ${expected}`);
  }

  private expectedControls(isLastTextOnly: boolean): string {
    return this.parts(isLastTextOnly).map(part => {
      const shown = [...part.isLine ? [] : ["name"], "time", ...part.isCopyable ? ["Copy"] : [],
        ...part.isLive || part.members.some(t => t.hasCheck) ? [part.members.some(t => t.isAsking) ? "waiting status" : "status", "Stop"] : [],
        ...part.isLine || isLastTextOnly && part.members.some(t => t.hasSteps) ? ["steps"] : []];
      return `${part.owner}: ${shown.join(", ")}`;
    }).join("; ");
  }

  private expectedLines(isLastTextOnly: boolean): string {
    return this.parts(isLastTextOnly).filter(t => t.isLine).map(({ start, end, members, isCommand }) => {
      const ended = members.filter(t => !t.isLive);
      const seconds = ended.length + (isCommand ? 1 : 0);
      const worked = isCommand || ended.some(t => t.hasSteps) ? `, worked for ${Resources.formatDuration(seconds * 1_000)}` : String.empty;
      return `${StepsGroup.clock(start)}${end === start ? String.empty : `\u2013${StepsGroup.clock(end)}`} PM${worked}`;
    }).join("; ");
  }

  private linesIn(feed: OtherChatsFeed, groups: readonly StepsGroup[]): string {
    return this.rowsIn(feed, groups).flatMap(t => [...t.querySelectorAll(".work-open")]).map(t => {
      const worked = /orked for (\S+)/.exec(Required.of(t.querySelector(".sent-toggle")).textContent)?.[1];
      const time = Required.of(t.querySelector(".work-time")).textContent.replace("\u00b7 ", String.empty).replace("\u202f", " ").trim();
      return Object.isUndefined(worked) ? time : `${time}, worked for ${worked}`;
    }).join("; ");
  }

  public expectedCopies(isLastTextOnly: boolean): readonly string[] {
    return this.parts(isLastTextOnly).filter(t => t.isCopyable).map(t => t.textWith(Resources.paragraphSeparator));
  }

  public static async copiesAsync(feed: OtherChatsFeed, clipboard: ClipboardWriterFixture): Promise<readonly string[]> {
    const buttons = feed.all(".nol-message-copy, .work-copy").filter(t => Object.isNull(t.closest(".from-person")));
    buttons.forEach(t => t.click());
    await Wait.until(() => expect(clipboard.texts).toHaveLength(buttons.length));
    return clipboard.texts;
  }

  public static async stoppedAsync(feed: OtherChatsFeed): Promise<readonly string[]> {
    feed.context.answer(MethodName.MessageCancel, t => feed.messageAt(Number(MessageIdParams.fromJson(t).messageId.slice(1))).toJson());
    feed.all(".cancel, .work-stop").forEach(t => t.click());
    await feed.view.settleAsync();
    return feed.context.requests.filter(t => t.method === "teamrun.messageCancel").map(t => MessageIdParams.fromJson(t.parameters).messageId);
  }

  public get approvals(): readonly Approval[] {
    return this.asked;
  }

  public get liveIds(): readonly string[] {
    return this.live;
  }

  private controlsIn(feed: OtherChatsFeed, groups: readonly StepsGroup[]): string {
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
      return shown.length === 0 ? [] : [`${owner.matches("nol-teamrun-work-line") ? "line above " : String.empty}${next ?? "the end"}: ${shown.join(", ")}`];
    }).join("; ");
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
      const isFolded = isLastTextOnly && !Object.isUndefined(before) && !member.staysInLine
        && (!member.keepsName(before) || member.isUnderCommand && !member.isLate && !before.isOther);
      if ((member.isUnderChat || member.isUnderCommand || member.staysInLine) && !isFolded)
        parts.push(new StepsPart(`line above ${member.staysInLine ? "the end" : id}`, minute, true, member.isUnderCommand));
      if (!member.staysInLine && member.keepsName(before))
        parts.push(new StepsPart(id, minute, false));
      Required.of(parts.at(-1)).add(member, minute, Required.of(this.texts[index]));
    }
    return parts;
  }

  private static clock(minute: number): string {
    return `${minute < 60 ? 12 : 1}:${String(minute % 60).padStart(2, "0")}`;
  }

  private static closedIn(feed: OtherChatsFeed): readonly HTMLElement[] {
    return feed.all(StepsGroup.closed).filter(t => t.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  }

  private static click(place: DOMRect): readonly Promise<unknown>[] {
    const frame = window.frameElement?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const scale = frame.width / window.innerWidth;
    const at = { x: frame.left + (place.left + place.width / 2) * scale, y: frame.top + (place.top + place.height / 2) * scale, button: "left", clickCount: 1 } as const;
    return (["mousePressed", "mouseReleased"] as const).map(type => cdp().send("Input.dispatchMouseEvent", { ...at, type }));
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
