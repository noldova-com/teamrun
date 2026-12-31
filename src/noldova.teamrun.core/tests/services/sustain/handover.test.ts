/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Handover, type HandoverHistory, HandoverRange, HandoverSummary, HandoverTurn, Resources } from "@noldova/teamrun.core";
import { InstructionKey, MessageAttachment } from "@noldova/teamrun.protocol";

@TestClass
export class HandoverTests {
  @TestMethod
  public leavesTheProviderItsRoomAndThePromptItsTextsAndFilesInBytesAndTakesAtMostItsMaximumAndGoesBelowZeroWhenTheyOverrun(): void {
    const files = [new MessageAttachment("chart.png", "image/png", 4, "D:/data/chart.png"), new MessageAttachment("notes.txt", "text/plain", 4, "D:/data/notes.txt")];

    const budgets = [Handover.budgetOf(null, ["abc"], []), Handover.budgetOf(40_000, ["é"], []), Handover.budgetOf(80_000, [], []),
      Handover.budgetOf(40_000, [], files), Handover.budgetOf(16_000, ["x"], []), Handover.budgetOf(null, ["abc"], [], 1_000)];

    Assert.areEqual("287997,71998,180000,35136,-1,997", budgets.join(","));
  }

  @TestMethod
  public keepsEveryTurnInOrderWhenTheyFitToTheByteThoughTheLeftOutLineWouldNot(): void {
    const turns = HandoverTests.turns(["a", "b", "c"], 10);

    Assert.areEqual(turns.map(t => t.text).join(Resources.transcriptSeparator), Handover.build("chat", turns, 34));
    Assert.isNull(Handover.build("chat", turns, 33));
    Assert.areEqual(String.empty, Handover.build("chat", [], 0));
    Assert.isNull(Handover.build("chat", [], -1));
  }

  @TestMethod
  public keepsTheFirstTurnAndTheNewestAndNamesTheOlderTurnsItLeavesOut(): void {
    const turns = HandoverTests.turns(["a", "b", "c", "d"], 200);
    const line = Resources.formatHandoverLeftOut([Resources.formatHandoverRange(2, 3)], "chat");

    const history = Handover.build("chat", turns, 404 + Handover.bytesOf(line));

    Assert.areEqual(["a".repeat(200), "d".repeat(200), line].join(Resources.transcriptSeparator), history);
  }

  @TestMethod
  public keepsATurnWhoseMessageAnotherTurnTellsTooAndNamesThatMessageWithTheOther(): void {
    const [first, ...others] = HandoverTests.turns(["a", "b", "c", "d"], 200);
    const turns = [first, new HandoverTurn(2, "b".repeat(200), false, false, [1]), ...others.slice(1)].filter(t => !Object.isUndefined(t));
    const line = Resources.formatHandoverLeftOut([Resources.formatHandoverRange(1, 3)], "chat");

    const history = Handover.build("chat", turns, 404 + Handover.bytesOf(line));

    Assert.areEqual(["a".repeat(200), "d".repeat(200), line].join(Resources.transcriptSeparator), history);
  }

  @TestMethod
  public shortensTurnsThatDoNotFitWholeBeforeItLeavesOlderOnesOutAndNamesThemApart(): void {
    const turns = [new HandoverTurn(1, "a".repeat(200)), new HandoverTurn(2, "b".repeat(6_000), true, true, [], () => "b".repeat(400)),
      new HandoverTurn(3, "c".repeat(6_000), true, true, [], () => "c".repeat(400)), new HandoverTurn(4, "d".repeat(200))];
    const line = Resources.formatHandoverLeftOut(["2"], "chat");

    const both = Handover.choose("chat", turns, 202 + 402 + 402 + 200);
    const one = Handover.choose("chat", turns, 202 + 402 + 202 + Handover.bytesOf(line));

    Assert.areEqual(["a".repeat(200), "b".repeat(400), "c".repeat(400), "d".repeat(200)].join(Resources.transcriptSeparator), both?.text);
    Assert.areEqual(["Ana's first message, the original request", "Message 4 whole", "Messages 2 to 3, with tool calls shortened to what was run and how it ended"].join("|"),
      Handover.carriedOf(turns, both?.kept ?? new Set(), "Ana", null, both?.covered, both?.shortened).join("|"));
    Assert.areEqual(["a".repeat(200), "c".repeat(400), "d".repeat(200), line].join(Resources.transcriptSeparator), one?.text);
    Assert.areEqual(["Ana's first message, the original request", "Message 4 whole", "Message 3, with tool calls shortened to what was run and how it ended",
      "Left out: message 2"].join("|"), Handover.carriedOf(turns, one?.kept ?? new Set(), "Ana", null, one?.covered, one?.shortened).join("|"));
  }

  @TestMethod
  public writesAShortFormOnceAndOnlyForATurnThatDoesNotFit(): void {
    let written = 0;
    const turns = [new HandoverTurn(1, "a".repeat(200)), new HandoverTurn(2, "b".repeat(6_000), true, true, [], () => {
      written++;
      return "b".repeat(400);
    })];

    Handover.choose("chat", turns, 10_000);
    const before = written;
    const history = Handover.choose("chat", turns, 202 + 402);

    Assert.areEqual(0, before);
    Assert.areEqual(["a".repeat(200), "b".repeat(400)].join(Resources.transcriptSeparator), history?.text);
    Assert.areEqual("b".repeat(400), turns[1]?.short);
    Assert.areEqual(1, written);
  }

  @TestMethod
  public choosesTheTurnsOfAVeryLongChatInTimeWithTheirNumberAndNamesThoseBetweenThem(): void {
    const turns = Array.from({ length: 20_000 }, (_, t) => new HandoverTurn(t * 3, "a".repeat(20), false, false, t % 100 === 50 ? [t * 3 + 1] : []));
    const begun = performance.now();

    const history = Handover.choose("chat", turns, 300_000);

    const elapsed = performance.now() - begun;
    const kept = [...history?.kept ?? []].toSorted((t, u) => t - u);
    const [first, second] = kept;
    const before = turns[(second ?? 0) - 1];
    Assert.areEqual(0, first);
    Assert.areEqual(kept.length - 1, 20_000 - (second ?? 0));
    const range = Resources.formatHandoverRange(3, Math.max(before?.sequence ?? 0, ...before?.placed ?? []));
    Assert.isTrue(history?.text.endsWith(Resources.formatHandoverLeftOut([range], "chat")) === true, range);
    Assert.isTrue(elapsed < 2_000, `Timing test: ${Math.round(elapsed)} ms`);
  }

  @TestMethod
  public endsAShortenedResultWithItsLastLineAndTheEndOfALongOne(): void {
    const long = "s".repeat(500) + "e".repeat(Resources.handoverEndingBytes);

    Assert.areEqual(["exit 1", "only", `${Resources.ellipsis}${"e".repeat(Resources.handoverEndingBytes)}`, String.empty].join("|"),
      [["first", "exit 1", "", ""].join(Resources.lineSeparator), "only", ["first", long].join(Resources.lineSeparator), String.empty]
        .map(t => Handover.endingOf(t)).join("|"));
  }

  @TestMethod
  public leavesOutAFirstTurnThatDoesNotFitAndStillTakesTheNewest(): void {
    const turns = [new HandoverTurn(1, "a".repeat(100)), ...HandoverTests.turns(["b", "c"], 10, 2)];
    const line = Resources.formatHandoverLeftOut(["1"], "chat");

    const history = Handover.build("chat", turns, 24 + Handover.bytesOf(line));

    Assert.areEqual(["b".repeat(10), "c".repeat(10), line].join(Resources.transcriptSeparator), history);
  }

  @TestMethod
  public saysWhichTurnsItChoseAndWhatItCarriedWholeOrByItsFirstTurnTheNewestAndThoseLeftOut(): void {
    const turns = [new HandoverTurn(1, "a".repeat(200)), new HandoverTurn(2, "b".repeat(200), true, true), new HandoverTurn(3, "c".repeat(200)),
      new HandoverTurn(5, "d".repeat(200), true), new HandoverTurn(6, "e".repeat(200), false, true)];
    const line = Resources.formatHandoverLeftOut([Resources.formatHandoverRange(2, 3)], "chat");

    const whole = Handover.choose("chat", turns, 10_000);
    const cut = Handover.choose("chat", turns, 606 + Handover.bytesOf(line));

    Assert.areEqual("0,1,2,3,4", [...whole?.kept ?? []].join(","));
    Assert.areEqual(turns.map(t => t.text).join(Resources.transcriptSeparator), whole?.text);
    Assert.areEqual("0,3,4", [...cut?.kept ?? []].toSorted((a, b) => a - b).join(","));
    Assert.areEqual(Handover.build("chat", turns, 606 + Handover.bytesOf(line)), cut?.text);
    Assert.isNull(Handover.choose("chat", turns, Handover.bytesOf(line) - 1));
    Assert.areEqual(["Messages 1 to 6 whole, with tool calls as one line each; the results of 2 and 5 cut to their start and end"].join("|"),
      Handover.carriedOf(turns, whole?.kept ?? new Set(), "Ana").join("|"));
    Assert.areEqual(["Ana's first message, the original request", "Messages 5 to 6 whole, with tool calls as one line each; the result of 5 cut to its start and end",
      "Left out: messages 2 to 3"].join("|"), Handover.carriedOf(turns, cut?.kept ?? new Set(), "Ana").join("|"));
    Assert.areEqual(["The chat's first message, the original request", "Left out: messages 2 to 6"].join("|"),
      Handover.carriedOf(turns, new Set([0]), null).join("|"));
    Assert.areEqual(["Message 6 whole, with tool calls as one line each", "Left out: messages 1 to 5"].join("|"), Handover.carriedOf(turns, new Set([4]), "Ana").join("|"));
    Assert.areEqual(String.empty, Handover.carriedOf([], new Set(), null).join("|"));
  }

  @TestMethod
  public saysWhatAHandoverAnswersAndWhatTheStoppedReplyWroteAndWhoReadsWhatWasLeftOut(): void {
    Assert.areEqual(["The message this answers", "The message this answers, and what the stopped reply wrote", "What the stopped reply wrote", "null"].join("|"),
      [Resources.formatHandoverCarriedAnswer(true, false), Resources.formatHandoverCarriedAnswer(true, true), Resources.formatHandoverCarriedAnswer(false, true),
        Resources.formatHandoverCarriedAnswer(false, false)].map(t => String(t)).join("|"));
    Assert.areEqual(["The message this answers, and what the stopped reply wrote, with 1 older step shortened",
      "What the stopped reply wrote, with 12 older steps shortened and the oldest 3 parts left out",
      "What the stopped reply wrote, with the oldest part left out"].join("|"),
    [Resources.formatHandoverCarriedAnswer(true, true, 1), Resources.formatHandoverCarriedAnswer(false, true, 12, 3),
      Resources.formatHandoverCarriedAnswer(false, true, 0, 1)].join("|"));
    Assert.areEqual("Codex reads what was left out with list-messages, as it reads any chat.", Resources.formatHandoverReads("Codex"));
    Assert.areEqual("Left out: message 4", Resources.formatHandoverCarriedLeftOut([new HandoverRange(4, 4)]));
  }

  @TestMethod
  public returnsNullWhenEvenTheLeftOutLineDoesNotFit(): void {
    const turns = HandoverTests.turns(["a", "b", "c"], 200);
    const line = Resources.formatHandoverLeftOut([Resources.formatHandoverRange(1, 3)], "chat");

    Assert.isNull(Handover.build("chat", turns, Handover.bytesOf(line) - 1));
    Assert.isNotNull(Handover.build("chat", turns, Handover.bytesOf(line)));
  }

  @TestMethod
  public putsTheSessionsSummaryAfterTheFirstTurnInPlaceOfTheTurnsItSummarizes(): void {
    const turns = HandoverTests.turns(["a", "b", "c", "d", "e"], 200);
    const summary = Resources.formatHandoverSummary("sum");
    const line = Resources.formatHandoverLeftOut([Resources.formatHandoverRange(2, 3)], "chat");

    const history = Handover.build("chat", turns, 10_000, new HandoverSummary("sum", 3));

    Assert.areEqual(["a".repeat(200), summary, "d".repeat(200), "e".repeat(200), line].join(Resources.transcriptSeparator), history);
  }

  @TestMethod
  public saysTheSummaryItCarriedByItsAuthorAndTheMessagesItCoversAndLeavesThoseOutOfItsLeftOutLine(): void {
    const turns = HandoverTests.turns(["a", "b", "c", "d", "e"], 200);
    const lead = [new HandoverTurn(1, "a".repeat(1_000)), ...HandoverTests.turns(["b", "c", "d"], 10, 2)];
    const compaction = new HandoverSummary("sum", 3, "Claude", true);
    const own = new HandoverSummary("sum", 3, "Codex", false);
    const unnamed = new HandoverSummary("sum", 3);
    const leading = new HandoverSummary("sum", 2, "Claude", true);
    const line = Resources.formatHandoverLeftOut([Resources.formatHandoverRange(1, 3)], "chat");

    const histories = [compaction, own, unnamed].map(t => Handover.choose("chat", turns, 10_000, t));
    const dropped = Handover.choose("chat", turns, 202 + Handover.bytesOf(Resources.formatHandoverLeftOut([Resources.formatHandoverRange(2, 5)], "chat")) + 12,
      compaction);
    const led = Handover.choose("chat", lead, Handover.bytesOf(Resources.formatHandoverSummary("sum")) + 2 + 12 + Handover.bytesOf(line), leading);
    const carried = (history: HandoverHistory | null, summary: HandoverSummary): string =>
      Handover.carriedOf(turns, history?.kept ?? new Set(), "Ana", summary, history?.covered).join("|");

    Assert.areEqual("1,2|1,2||", [...histories, dropped].map(t => [...t?.covered ?? []].join(",")).join("|"));
    Assert.areEqual([
      ["Ana's first message, the original request", "Claude's last compaction summary, covering messages 2 to 3", "Messages 4 to 5 whole"],
      ["Ana's first message, the original request", "Codex's handover summary, covering messages 2 to 3", "Messages 4 to 5 whole"],
      ["Ana's first message, the original request", "Messages 4 to 5 whole", "Left out: messages 2 to 3"],
      ["Ana's first message, the original request", "Left out: messages 2 to 5"]
    ].map(t => t.join("|")).join("/"), [carried(histories[0] ?? null, compaction), carried(histories[1] ?? null, own), carried(histories[2] ?? null, unnamed),
      carried(dropped, compaction)].join("/"));
    Assert.areEqual(["Claude's last compaction summary, covering messages 1 to 2", "Message 4 whole", "Left out: message 3"].join("|"),
      Handover.carriedOf(lead, led?.kept ?? new Set(), "Ana", leading, led?.covered).join("|"));
  }

  @TestMethod
  public cutsTheSummaryToItsStartAndEndWhenItDoesNotFitAndTakesItBeforeTheNewerTurns(): void {
    const turns = HandoverTests.turns(["a", "b", "c", "d", "e"], 200);
    const whole = Resources.formatHandoverSummary("x".repeat(1_000));
    const line = Resources.formatHandoverLeftOut([Resources.formatHandoverRange(2, 5)], "chat");
    const room = 300;
    const marker = Handover.bytesOf(Resources.formatHandoverSummaryCut(Handover.bytesOf(whole)));
    const half = Math.floor((room - marker - 2 * Handover.bytesOf(Resources.lineSeparator)) / 2);
    const cut = [whole.slice(0, half), Resources.formatHandoverSummaryCut(Handover.bytesOf(whole) - 2 * half), whole.slice(-half)].join(Resources.lineSeparator);

    const history = Handover.build("chat", turns, 202 + Handover.bytesOf(line) + 2 + room, new HandoverSummary("x".repeat(1_000), 3));

    Assert.areEqual(["a".repeat(200), cut, line].join(Resources.transcriptSeparator), history);
  }

  @TestMethod
  public namesTheMessagesAReplysTextShowsInsideItWithTheReply(): void {
    const turns = [new HandoverTurn(1, "a".repeat(200)), new HandoverTurn(4, "b".repeat(200), false, false, [5, 7]), new HandoverTurn(6, "c".repeat(200)),
      new HandoverTurn(8, "d".repeat(200))];
    const line = Resources.formatHandoverLeftOut([Resources.formatHandoverRange(4, 7)], "chat");

    const cut = Handover.choose("chat", turns, 404 + Handover.bytesOf(line));

    Assert.areEqual(["a".repeat(200), "d".repeat(200), line].join(Resources.transcriptSeparator), cut?.text);
    Assert.areEqual(["Ana's first message, the original request", Resources.formatHandoverCarriedWhole([new HandoverRange(4, 5), new HandoverRange(7, 8)], false, []),
      "Left out: message 6"].join("|"), Handover.carriedOf(turns, new Set([0, 1, 3]), "Ana").join("|"));
  }

  @TestMethod
  public dropsTheSummaryWhenNotEvenItsCutFits(): void {
    const turns = HandoverTests.turns(["a", "b", "c", "d", "e"], 200);
    const line = Resources.formatHandoverLeftOut([Resources.formatHandoverRange(2, 5)], "chat");

    const history = Handover.build("chat", turns, 202 + Handover.bytesOf(line) + 12, new HandoverSummary("x".repeat(1_000), 3));

    Assert.areEqual(["a".repeat(200), line].join(Resources.transcriptSeparator), history);
    Assert.areEqual(String.empty, Handover.build("chat", [], 10, new HandoverSummary("x".repeat(1_000), 0)));
  }

  @TestMethod
  public leadsWithTheSummaryWhenTheFirstTurnDoesNotFit(): void {
    const turns = [new HandoverTurn(1, "a".repeat(1_000)), ...HandoverTests.turns(["b", "c", "d"], 10, 2)];
    const summary = Resources.formatHandoverSummary("sum");
    const line = Resources.formatHandoverLeftOut([Resources.formatHandoverRange(1, 3)], "chat");

    const history = Handover.build("chat", turns, Handover.bytesOf(summary) + 2 + 12 + Handover.bytesOf(line), new HandoverSummary("sum", 2));

    Assert.areEqual([summary, "d".repeat(10), line].join(Resources.transcriptSeparator), history);
  }

  @TestMethod
  public cutsALongResultToItsStartAndEndNamingItsMessageAndWhatWasLeftOut(): void {
    const short = "x".repeat(Resources.handoverResultBytes);
    const long = "s".repeat(1_500) + "m".repeat(1_000) + "e".repeat(1_500);

    Assert.areEqual(short, Handover.cut(short, 7));
    Assert.areEqual(["s".repeat(1_000), Resources.formatHandoverCut(2_000, 7), "e".repeat(1_000)].join(Resources.lineSeparator), Handover.cut(long, 7));
    Assert.areEqual(["s".repeat(1_000), "[2000 of 7]", "e".repeat(1_000)].join(Resources.lineSeparator),
      Handover.cut(long, 7, new Map([[InstructionKey.HandoverResultCut, "[{bytes} of {message}]"]])));
  }

  @TestMethod
  public cutsAResultOnlyBetweenCharacters(): void {
    const cut = Handover.cut("€".repeat(1_000), 3);

    Assert.areEqual(["€".repeat(333), Resources.formatHandoverCut(1_002, 3), "€".repeat(333)].join(Resources.lineSeparator), cut);
    Assert.areEqual(5, Handover.bytesOf("é€"));
  }

  private static turns(letters: readonly string[], length: number, first: number = 1): HandoverTurn[] {
    return letters.map((letter, index) => new HandoverTurn(first + index, letter.repeat(length)));
  }
}
