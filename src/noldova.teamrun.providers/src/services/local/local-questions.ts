/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { type ITurnListener, QuestionAsk } from "@noldova/teamrun.core";
import { ApprovalQuestion, type QuestionAnswer, QuestionOption } from "@noldova/teamrun.protocol";

import { LocalChatTool } from "../../models/local-chat-tool.js";
import type { LocalToolCall } from "../../models/local-tool-call.js";
import { LocalToolResult } from "../../models/local-tool-result.js";
import { FailureDescriber } from "../failure-describer.js";
import { LocalResources } from "./local-resources.js";

export class LocalQuestions {
  public static readonly askPerson: string = "ask_person";
  private static readonly questionsField: string = "questions";
  private static readonly questionField: string = "question";
  private static readonly headerField: string = "header";
  private static readonly optionsField: string = "options";
  private static readonly labelField: string = "label";
  private static readonly descriptionField: string = "description";
  private static readonly multipleField: string = "multiple";
  private readonly listener: ITurnListener;
  private readonly signal: AbortSignal;

  public constructor(listener: ITurnListener, signal: AbortSignal) {
    this.listener = listener;
    this.signal = signal;
  }

  public static get definition(): LocalChatTool {
    const text: JsonObject = { type: "string" };
    const option: JsonObject = { type: "object", properties: { label: text, description: text }, required: [LocalQuestions.labelField] };
    const question: JsonObject = {
      type: "object",
      properties: {
        question: text,
        header: { type: "string", description: "One to three words that name the question." },
        options: { type: "array", items: option, description: "Answers to choose from. The person can always write their own." },
        multiple: { type: "boolean", description: "Whether the person may choose several." }
      },
      required: [LocalQuestions.questionField]
    };
    return new LocalChatTool(LocalQuestions.askPerson, "Asks the person questions and waits for their answers. Use it when you can't go on without a choice of theirs.",
      { type: "object", properties: { questions: { type: "array", items: question } }, required: [LocalQuestions.questionsField] });
  }

  public async askAsync(call: LocalToolCall): Promise<LocalToolResult> {
    let ask: QuestionAsk;
    try {
      const questions = JsonReader.fromValue(call.input).readObjectArray(LocalQuestions.questionsField).map(LocalQuestions.read);
      if (questions.length === 0)
        return LocalToolResult.failed(LocalResources.questionsMissing);
      ask = new QuestionAsk(call.id, LocalQuestions.askPerson, questions);
    }
    catch (error) {
      return LocalToolResult.failed(FailureDescriber.describe(error));
    }
    const answers = await this.listener.onQuestionsAsked(ask, this.signal);
    return LocalToolResult.ok(Object.isNull(answers) ? LocalResources.questionsSkipped
      : ask.questions.map(t => LocalQuestions.tell(t, answers.find(u => u.questionId === t.id))).join("\n\n"));
  }

  private static read(reader: JsonReader, index: number): ApprovalQuestion {
    const options = reader.hasField(LocalQuestions.optionsField) ? reader.readObjectArray(LocalQuestions.optionsField) : [];
    return new ApprovalQuestion(String(index + 1), LocalQuestions.textOf(reader, LocalQuestions.headerField), reader.readNonBlankString(LocalQuestions.questionField),
      options.map(t => new QuestionOption(t.readNonBlankString(LocalQuestions.labelField), LocalQuestions.textOf(t, LocalQuestions.descriptionField))),
      reader.hasField(LocalQuestions.multipleField) && reader.readBoolean(LocalQuestions.multipleField), true, false);
  }

  private static textOf(reader: JsonReader, field: string): string {
    return reader.hasField(field) ? reader.readString(field) : String.empty;
  }

  private static tell(question: ApprovalQuestion, answer: QuestionAnswer | undefined): string {
    const given = Object.isUndefined(answer) ? [LocalResources.questionUnanswered] : [
      ...answer.choices.length === 0 ? [] : [LocalResources.formatChosen(answer.choices)],
      ...Object.isNull(answer.text) ? [] : [LocalResources.formatWritten(answer.text)]];
    return [question.text, ...given].join("\n");
  }
}
