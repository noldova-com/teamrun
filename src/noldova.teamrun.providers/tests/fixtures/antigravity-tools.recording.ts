/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export const AntigravityToolsRecording: { readonly source: string; readonly mcp: readonly JsonObject[]; readonly question: readonly JsonObject[] } = {
  "source": "Google's Antigravity CLI 1.5.28 (agy acp) over ACP on macOS x64, signed in, recorded 2026-12-11: a call_mcp_tool call to the echo tool of a stdio MCP server named probe, allowed, and an ask_question call whose question came as an elicitation/create form, which the client cancelled; usage updates left out, the home folder renamed",
  "mcp": [
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_7091828408544384224",
          "name": "call_mcp_tool",
          "args": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          },
          "status": "in_progress",
          "kind": "execute",
          "title": "MCP Tool echo",
          "rawInput": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_7091828408544384224",
          "name": "call_mcp_tool",
          "args": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          },
          "status": "pending",
          "kind": "execute",
          "title": "MCP Tool echo",
          "rawInput": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          }
        }
      }
    },
    {
      "id": "permission-0",
      "method": "session/request_permission",
      "params": {
        "toolCall": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_7091828408544384224",
          "name": "call_mcp_tool",
          "args": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          },
          "status": "pending",
          "kind": "execute",
          "title": "MCP Tool echo",
          "rawInput": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          }
        },
        "options": [
          {
            "optionId": "allow",
            "name": "Allow",
            "kind": "allow_once"
          },
          {
            "optionId": "deny",
            "name": "Deny",
            "kind": "reject_once"
          }
        ]
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_7091828408544384224",
          "name": "call_mcp_tool",
          "args": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          },
          "status": "in_progress",
          "kind": "execute",
          "title": "MCP Tool echo",
          "rawInput": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_7091828408544384224",
          "name": "call_mcp_tool",
          "args": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          },
          "status": "completed",
          "kind": "execute",
          "title": "MCP Tool echo",
          "rawInput": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          },
          "rawOutput": "echo: hi",
          "content": [
            {
              "type": "content",
              "content": {
                "type": "text",
                "text": "echo: hi"
              }
            }
          ]
        }
      }
    }
  ],
  "question": [
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_7412188152869311541",
          "name": "ask_question",
          "args": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          },
          "status": "in_progress",
          "kind": "other",
          "title": "Run ask_question",
          "rawInput": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_7412188152869311541",
          "name": "ask_question",
          "args": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          },
          "status": "pending",
          "kind": "other",
          "title": "Run ask_question",
          "rawInput": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          }
        }
      }
    },
    {
      "id": "question-0",
      "method": "elicitation/create",
      "params": {
        "toolCallId": "call_7412188152869311541",
        "mode": "form",
        "message": "The agent has a question.",
        "requestedSchema": {
          "type": "object",
          "properties": {
            "q1": {
              "type": "string",
              "title": "Which color do you prefer, red or blue?",
              "oneOf": [
                {
                  "const": "1",
                  "title": "Red"
                },
                {
                  "const": "2",
                  "title": "Blue"
                }
              ]
            },
            "q1_other": {
              "type": "string",
              "title": "Other",
              "description": "Optional free-form answer to: Which color do you prefer, red or blue?"
            }
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_7412188152869311541",
          "name": "ask_question",
          "args": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          },
          "status": "in_progress",
          "kind": "other",
          "title": "Run ask_question",
          "rawInput": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_7412188152869311541",
          "name": "ask_question",
          "args": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          },
          "status": "completed",
          "kind": "other",
          "title": "Run ask_question",
          "rawInput": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "agent_message_chunk",
          "content": {
            "type": "text",
            "text": "You skipped the question (`User Skipped`)."
          },
          "messageId": "step-9"
        }
      }
    }
  ]
};
