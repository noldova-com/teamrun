/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LargeChatShape } from "../../models/large-database/large-chat-shape.js";

export class LargeDatabaseResources {
  public static readonly moduleId: string = "teamrun";
  public static readonly sizeOption: string = "--gigabytes";
  public static readonly sizePattern: RegExp = /^\d{1,6}(?:\.\d{1,3})?$/u;
  public static readonly bytesPerGigabyte: number = 1_000_000_000;
  public static readonly usage: string = "Usage: npm run seed:large -- --gigabytes <size>, with a size above 0, such as 10 or 2.5; the smallest database it writes is about 1 GB.\n";
  public static readonly shapes: readonly LargeChatShape[] = [new LargeChatShape(10, 20, 1), new LargeChatShape(5, 250, 1), new LargeChatShape(1, 5000, 100)];
  public static readonly copiedTables: readonly string[] =
    ["chats", "messages", "messageFacts", "approvals", "backgroundTasks", "chatWakes", "pages", "pageVersions", "__changes"];
  public static readonly projects: number = 5;
  public static readonly days: number = 730;
  public static readonly millisecondsPerDay: number = 86_400_000;
  public static readonly dayLength: number = 10;
  public static readonly markLength: number = 12;
  public static readonly hexRadix: number = 16;
  public static readonly padding: string = "0";
  public static readonly sequenceDigits: number = 8;
  public static readonly writtenShare: number = 0.9;
  public static readonly progressSteps: number = 10;
  public static readonly roomFactor: number = 1.1;
  public static readonly templateBytesPerPair: number = 150_000;
  public static readonly nameColumn: string = "name";
  public static readonly typeColumn: string = "type";
  public static readonly keyColumn: string = "pk";
  public static readonly lastColumn: string = "last";
  public static readonly sizeColumn: string = "size";
  public static readonly integerType: string = "INTEGER";
  public static readonly textType: string = "TEXT";
  public static readonly columnSeparator: string = ", ";
  public static readonly selectColumns: string = "SELECT name, type, pk FROM pragma_table_info(?)";
  public static readonly selectSize: string = "SELECT page_count * page_size AS size FROM pragma_page_count(), pragma_page_size()";
  public static readonly messagesTable: string = "messages";
  public static readonly searchTable: string = "messageText";
  public static readonly searchColumns: string = "rowid, text";
  public static readonly copiedSearchText: string = `t.rowid + ?, ${LargeDatabaseResources.formatCopiedText("text")}`;
  public static readonly pageFileName: string = "page.html";
  public static readonly showPageTool: string = "teamrun_show_page";
  public static readonly pathArgument: string = "path";
  public static readonly titleArgument: string = "title";
  public static readonly idField: string = "id";
  public static readonly pageDeadlineMilliseconds: number = 30_000;
  public static readonly pageTitle: string = "Synthetic report";
  public static readonly pageRows: number = 1000;
  public static readonly attachmentInterval: number = 25;
  public static readonly approvalInterval: number = 10;
  public static readonly taskInterval: number = 10;
  public static readonly taskKind: string = "command";
  public static readonly wakeKind: string = "Command";
  public static readonly wakeState: string = "Delivered";
  public static readonly longReplyInterval: number = 25;
  public static readonly longReplySteps: number = 300;
  public static readonly largeDiffInterval: number = 100;
  public static readonly largeDiffLines: number = 24_000;
  public static readonly toolSteps: number = 3;
  public static readonly commandKinds: number = 3;
  public static readonly commandTool: string = "Bash";
  public static readonly command: string = "npm test";
  public static readonly allowedLabel: string = "Allow once";
  public static readonly allowedDecision: string = "allow";
  public static readonly readTool: string = "Read";
  public static readonly updateKind: string = "update";
  public static readonly completedStatus: string = "completed";
  public static readonly diffText: string = "Changed a file";
  public static readonly reasoning: string = "Compares the earlier answer with the files before it changes one.";
  public static readonly writeTool: string = "Write";
  public static readonly sendTool: string = "mcp__teamrun__teamrun_send_message";
  public static readonly addKind: string = "add";
  public static readonly workingTreeSource: string = "workingTree";
  public static readonly changesNoteField: string = "changesNote";
  public static readonly outsideFilesField: string = "outsideFiles";
  public static readonly readLines: readonly number[] = [30, 90];
  public static readonly sourceFiles: number = 40;
  public static readonly versionTurns: number = 5;
  public static readonly versionChanges: number = 3;
  public static readonly outputLines: readonly number[] = [8, 70];
  public static readonly shortOutputLines: number = 2;
  public static readonly writeLines: readonly number[] = [60, 600];
  public static readonly answerParagraphs: readonly number[] = [6, 30];
  public static readonly writeInterval: number = 4;
  public static readonly sendInterval: number = 3;
  public static readonly buildListInterval: number = 50;
  public static readonly buildListFiles: number = 3000;
  public static readonly outsideFiles: number = 40;
  public static readonly outsideBucket: number = 10;
  public static readonly seedStart: number = 0x9e3779b9;
  public static readonly seedMultiplier: number = 0x85ebca6b;
  public static readonly seedIncrement: number = 0x6d2b79f5;
  public static readonly indent: string = "  ";
  public static readonly diffSigns: readonly string[] = ["+", "-", "+", " "];
  public static readonly indentLevels: number = 4;
  public static readonly codeLineKinds: number = 5;
  public static readonly outputLineKinds: number = 3;
  public static readonly valueNumbers: number = 10_000;
  public static readonly millisecondNumbers: number = 5000;
  public static readonly lineNumbers: number = 400;
  public static readonly pathNumbers: number = 200;
  public static readonly sentenceNumbers: number = 4;
  public static readonly wordNumbers: number = 12;
  public static readonly extensions: readonly string[] = ["ts", "js", "json", "md", "css", "html", "map", "d.ts"];
  public static readonly operators: readonly string[] = ["===", "!==", "<", ">", "<=", ">="];
  public static readonly types: readonly string[] =
    ["string", "number", "boolean", "readonly string[]", "Promise<void>", "JsonObject | null", "Map<string, number>"];
  public static readonly words: readonly string[] = ("account action adapter answer approval array batch block branch buffer build cache call card "
    + "change chat check child "
    + "client column command commit config connection content context copy count cursor data database date delay detail diff draft entry error event file "
    + "filter flag folder frame handle header history hook index input item job key label layout length limit line list load lock log map mark measure "
    + "message mode model module name node note offset option order output owner packet page pane parent part patch path payload plan pool position "
    + "process project provider query queue range reader record reply request result route row rule run sample scope search session setting shape "
    + "signal size source state status step store stream task teammate text thread time timer token tool total tree turn update user value version "
    + "view wake window worker write").split(" ");

  public static formatProjectFolder(index: number): string {
    return `large-database-${index + 1}`;
  }

  public static formatTitle(pairs: number, mark: string): string {
    return `${pairs * 2} messages ${mark}`;
  }

  public static formatMark(value: number): string {
    return value.toString(LargeDatabaseResources.hexRadix).padStart(LargeDatabaseResources.markLength, LargeDatabaseResources.padding);
  }

  public static formatMessageId(sequence: number, mark: string): string {
    return `${LargeDatabaseResources.formatSequence(sequence)}-0000-7000-8000-${mark}`;
  }

  public static formatApprovalId(sequence: number, mark: string): string {
    return `${LargeDatabaseResources.formatSequence(sequence)}-0000-7001-8000-${mark}`;
  }

  public static formatTaskId(sequence: number, mark: string): string {
    return `${LargeDatabaseResources.formatSequence(sequence)}-0000-7002-8000-${mark}`;
  }

  public static formatWakeId(sequence: number, mark: string): string {
    return `${LargeDatabaseResources.formatSequence(sequence)}-0000-7003-8000-${mark}`;
  }

  public static formatWake(id: string, chatId: string, messageId: string, taskId: string, createdAt: string): string {
    return JSON.stringify({
      id, kind: LargeDatabaseResources.wakeKind, chatId, sourceMessageId: messageId, watchedChatId: chatId, watchedIds: [taskId], state: LargeDatabaseResources.wakeState,
      text: LargeDatabaseResources.command, hop: null, turns: null, continued: [], createdAt
    });
  }

  public static templateBytesOf(shapes: readonly LargeChatShape[]): number {
    return shapes.reduce((total, t) => total + t.chats * t.pairs * LargeDatabaseResources.templateBytesPerPair, 0);
  }

  public static formatRequest(turn: number, mark: string): string {
    return `Request ${turn} of ${mark}: look at the measurements again and say what changed.`;
  }

  public static formatAnswer(turn: number): string {
    return Array.from({ length: 1 + turn % 6 }, (_, index) => `Part ${index + 1} of answer ${turn}. The reader stays on the same text while the rows around it are measured. `
      + "Short requests and long explanations take turns with code, tables and recorded steps. **This is synthetic content**, with `inline code` and enough words to wrap.").join("\n\n");
  }

  public static formatCommandOutput(turn: number, step: number): string {
    const lines = Array.from({ length: 10 + (turn * 7 + step * 13) % 40 }, (_, index) => `PASS check-${turn}-${step}-${index + 1}: synthetic output, not a test that ran`);
    return `$ ${LargeDatabaseResources.command}\n${lines.join("\n")}`;
  }

  public static diffLengthOf(turn: number): number {
    return turn % LargeDatabaseResources.largeDiffInterval === 0 ? LargeDatabaseResources.largeDiffLines : 20 + turn * 37 % 800;
  }

  public static formatDiffHeader(length: number): string {
    return `@@ -1,${length} +1,${length} @@`;
  }

  public static formatCodeHeader(mark: string): string {
    return `// Synthetic file of ${mark}, not code that ran`;
  }

  public static formatOutputHeader(mark: string): string {
    return `$ ${LargeDatabaseResources.command} # synthetic output of ${mark}`;
  }

  public static formatProseHeader(mark: string): string {
    return `Synthetic answer of ${mark}.`;
  }

  public static formatWritten(path: string): string {
    return `Wrote ${path}`;
  }

  public static formatOutside(count: number): string {
    return `${count} files changed outside the project folder.`;
  }

  public static formatBuilt(count: number): string {
    return `Built ${count} files`;
  }

  public static formatPage(): string {
    const rows = Array.from({ length: LargeDatabaseResources.pageRows }, (_, index) => `<tr><td>${index + 1}</td><td>${index * 31 % 997}</td><td>A synthetic row of a synthetic report</td></tr>`);
    return `<!doctype html><title>${LargeDatabaseResources.pageTitle}</title><table>${rows.join("\n")}</table>`;
  }

  public static formatLastRow(table: string): string {
    return `SELECT COALESCE(MAX(rowid), 0) AS last FROM "${table}"`;
  }

  public static formatCopiedColumn(column: string): string {
    return `"${column}"`;
  }

  public static formatCopiedText(column: string): string {
    return `replace(replace(replace(t."${column}", n.chatMark, n.newChatMark), n.pageMark, n.newPageMark), n.day, n.newDay)`;
  }

  public static formatCopiedValue(column: string): string {
    return `t."${column}"`;
  }

  public static formatCopy(table: string, columns: string, values: string): string {
    return `INSERT INTO "${table}" (${columns}) SELECT ${values} FROM "${table}" t CROSS JOIN (SELECT ? AS chatMark, ? AS newChatMark, ? AS pageMark, ? AS newPageMark, `
      + "? AS day, ? AS newDay) n WHERE t.rowid > ? AND t.rowid <= ? ORDER BY t.rowid";
  }

  public static formatExisting(file: string): string {
    return `${file} already exists; name a data folder without a TeamRun database.`;
  }

  public static formatNoRoom(needed: number, free: number): string {
    return `The database needs ${LargeDatabaseResources.formatGigabytes(needed)} GB on the disk, and ${LargeDatabaseResources.formatGigabytes(free)} GB is free.`;
  }

  public static formatProgress(bytes: number, milliseconds: number): string {
    return `${LargeDatabaseResources.formatGigabytes(bytes)} GB after ${Math.round(milliseconds / 1000)} s\n`;
  }

  public static formatSeeded(file: string, bytes: number, chats: number, milliseconds: number): string {
    return `Wrote ${file}: ${LargeDatabaseResources.formatGigabytes(bytes)} GB with ${chats} chats in ${Math.round(milliseconds / 1000)} s.\n`;
  }

  private static formatGigabytes(bytes: number): string {
    return (bytes / LargeDatabaseResources.bytesPerGigabyte).toFixed(2);
  }

  private static formatSequence(sequence: number): string {
    return sequence.toString(LargeDatabaseResources.hexRadix).padStart(LargeDatabaseResources.sequenceDigits, LargeDatabaseResources.padding);
  }
}
