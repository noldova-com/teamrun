/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export class AcpToolNameRecording {
  public static readonly sources: ReadonlyMap<string, string> = new Map([
    ["claude", "Claude Agent ACP 0.120.1, two calls of an MCP server named teamrun with made-up text, answered by a stub model, recorded"
      + " 2026-12-26; its auto mode couldn't reach a reviewer, so both calls failed, and the one permission request comes from a "
      + "later try of the second call; long texts cut"],
    ["codex", "Codex ACP 2.18.0, two calls of an MCP server named teamrun with made-up text, answered by a stub model, recorded 2026-12"
      + "-26; its automatic review refused both calls, and the review's own steps are left out; long texts cut"],
    ["goose", "Goose 1.64.0, two calls of an MCP server named teamrun with made-up text, answered by a stub model, recorded 2026-12-26;"
      + " message ids, times and the model left out"],
    ["kimi", "Kimi Code CLI 2.11.0, two calls of an MCP server named teamrun with made-up text, answered by a stub model, recorded 202"
      + "6-12-26; session ids left out"],
    ["kilo", "Kilo 7.8.32, two calls of an MCP server named teamrun with made-up text, answered by a stub model, recorded 2026-12-26; "
      + "the permission requests' options are made up, since the recording kept only their calls"],
    ["opencode", "OpenCode 1.18.31, two calls of an MCP server named teamrun with made-up text, answered by a stub model, recorded 2026-12"
      + "-26; session ids left out"],
    ["vibe", "Mistral Vibe 3.2.8, two calls of an MCP server named teamrun with made-up text, answered by a stub model, recorded 2026-"
      + "12-26; session ids left out"],
    ["qwen", "Qwen Code 0.32.0, two calls of an MCP server named teamrun with made-up text, answered by a stub model, recorded 2026-12"
      + "-26; its search for the two tools and its timings' own updates are left out; long texts cut"],
    ["opencode2", "OpenCode 2.6.7, two calls of an MCP server named teamrun with made-up text, each from a script for its own execute tool,"
      + " answered by a stub model, recorded 2026-12-26; session ids left out"],
    ["fx", "fx 0.0.21, three calls of an MCP server named teamrun with made-up text, answered by a stub model, recorded 2026-12-27; "
      + "session ids left out"],
    ["sigit", "siGit Code 1.7.12, two calls of an MCP server named teamrun with made-up text, answered by a stub model, recorded 2026-12-27; "
      + "the calls' ids are made up"],
    ["fast-agent", "fast-agent 0.10.66, two calls of an MCP server named teamrun with made-up text, answered by a stub model, recorded 2026-12-27; "
      + "the calls' ids are made up"]
  ]);
  public static readonly messages: ReadonlyMap<string, readonly JsonObject[]> = new Map<string, readonly JsonObject[]>([
    ["claude", [
      {
        "method": "session/update",
        "params": {
          "update": {
            "_meta": {
              "claudeCode": {
                "toolName": "mcp__teamrun__terminal_write"
              }
            },
            "toolCallId": "call-1",
            "sessionUpdate": "tool_call",
            "name": "mcp__teamrun__terminal_write",
            "rawInput": {},
            "status": "pending",
            "title": "teamrun: terminal_write",
            "kind": "other",
            "content": []
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "_meta": {
              "claudeCode": {
                "toolName": "mcp__teamrun__terminal_write"
              }
            },
            "toolCallId": "call-1",
            "sessionUpdate": "tool_call_update",
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "failed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Permission denied: Auto mode could not evaluate this action and is blocking it for safety "
                }
              }
            ],
            "_meta": {
              "claudeCode": {
                "toolName": "mcp__teamrun__terminal_write",
                "toolResponse": {
                  "decisionReasonType": "classifier",
                  "decisionReason": "Auto mode could not evaluate this action and is blocking it for safety — run with --debug ",
                  "message": "Auto mode could not evaluate this action and is blocking it for safety — run with --debug "
                }
              }
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "_meta": {
              "claudeCode": {
                "toolName": "mcp__teamrun__terminal_write",
                "nonExecutionKind": "automode-parsing-error"
              }
            },
            "toolCallId": "call-1",
            "sessionUpdate": "tool_call_update",
            "rawOutput": "Auto mode could not evaluate this action and is blocking it for safety — run with --debug ",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "```\nAuto mode could not evaluate this action and is blocking it for safety — run with --de"
                }
              }
            ]
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "_meta": {
              "claudeCode": {
                "toolName": "mcp__teamrun__browser_type"
              }
            },
            "toolCallId": "call-2",
            "sessionUpdate": "tool_call",
            "name": "mcp__teamrun__browser_type",
            "rawInput": {},
            "status": "pending",
            "title": "teamrun: browser_type",
            "kind": "other",
            "content": []
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "_meta": {
              "claudeCode": {
                "toolName": "mcp__teamrun__browser_type"
              }
            },
            "toolCallId": "call-2",
            "sessionUpdate": "tool_call_update",
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            }
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-2",
            "name": "mcp__teamrun__browser_type",
            "status": "pending",
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            },
            "title": "teamrun: browser_type",
            "kind": "other",
            "content": [],
            "_meta": {
              "claudeCode": {
                "toolName": "mcp__teamrun__browser_type",
                "mcpServer": {
                  "name": "teamrun",
                  "source": "dynamic"
                }
              }
            }
          },
          "options": [
            {
              "optionId": "allow-once",
              "name": "Yes",
              "kind": "allow_once"
            },
            {
              "optionId": "allow-with-updates",
              "name": "Yes, and don't ask again for Browser Type commands",
              "kind": "allow_always"
            },
            {
              "optionId": "reject",
              "name": "No",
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
            "toolCallId": "call-2",
            "status": "failed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Permission denied: Auto mode could not evaluate this action and is blocking it for safety "
                }
              }
            ],
            "_meta": {
              "claudeCode": {
                "toolName": "mcp__teamrun__browser_type",
                "toolResponse": {
                  "decisionReasonType": "classifier",
                  "decisionReason": "Auto mode could not evaluate this action and is blocking it for safety — run with --debug ",
                  "message": "Auto mode could not evaluate this action and is blocking it for safety — run with --debug "
                }
              }
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "_meta": {
              "claudeCode": {
                "toolName": "mcp__teamrun__browser_type",
                "nonExecutionKind": "automode-parsing-error"
              }
            },
            "toolCallId": "call-2",
            "sessionUpdate": "tool_call_update",
            "rawOutput": "Auto mode could not evaluate this action and is blocking it for safety — run with --debug ",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "```\nAuto mode could not evaluate this action and is blocking it for safety — run with --de"
                }
              }
            ]
          }
        }
      }
    ]],
    ["codex", [
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-1",
            "kind": "execute",
            "title": "teamrun: terminal_write",
            "status": "in_progress",
            "rawInput": {
              "server": "teamrun",
              "tool": "terminal_write",
              "arguments": {
                "terminal_id": "t-1",
                "keys": "made-up keys"
              }
            },
            "_meta": {
              "is_mcp_tool_call": true
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "failed",
            "rawOutput": {
              "result": null,
              "error": {
                "message": "Automatic approval review failed: guardian assessment was not valid JSON\nThe action was no"
              }
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-2",
            "kind": "execute",
            "title": "teamrun: browser_type",
            "status": "in_progress",
            "rawInput": {
              "server": "teamrun",
              "tool": "browser_type",
              "arguments": {
                "reference": "e1",
                "text": "made-up text"
              }
            },
            "_meta": {
              "is_mcp_tool_call": true
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "failed",
            "rawOutput": {
              "result": null,
              "error": {
                "message": "Automatic approval review failed: guardian assessment was not valid JSON\nThe action was no"
              }
            }
          }
        }
      }
    ]],
    ["goose", [
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-1",
            "title": "teamrun: terminal write",
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            },
            "_meta": {
              "goose": {
                "toolCall": {
                  "toolName": "teamrun__terminal_write",
                  "extensionName": "teamrun"
                }
              }
            }
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-1",
            "kind": "other",
            "status": "pending",
            "title": "teamrun: terminal write",
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            }
          },
          "options": [
            {
              "optionId": "allow_always",
              "name": "allow_always",
              "kind": "allow_always"
            },
            {
              "optionId": "allow_once",
              "name": "allow_once",
              "kind": "allow_once"
            },
            {
              "optionId": "reject_once",
              "name": "reject_once",
              "kind": "reject_once"
            },
            {
              "optionId": "reject_always",
              "name": "reject_always",
              "kind": "reject_always"
            }
          ]
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Done."
                }
              }
            ]
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-2",
            "title": "teamrun: browser type",
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            },
            "_meta": {
              "goose": {
                "toolCall": {
                  "toolName": "teamrun__browser_type",
                  "extensionName": "teamrun"
                }
              }
            }
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-2",
            "kind": "other",
            "status": "pending",
            "title": "teamrun: browser type",
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            }
          },
          "options": [
            {
              "optionId": "allow_always",
              "name": "allow_always",
              "kind": "allow_always"
            },
            {
              "optionId": "allow_once",
              "name": "allow_once",
              "kind": "allow_once"
            },
            {
              "optionId": "reject_once",
              "name": "reject_once",
              "kind": "reject_once"
            },
            {
              "optionId": "reject_always",
              "name": "reject_always",
              "kind": "reject_always"
            }
          ]
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Done."
                }
              }
            ]
          }
        }
      }
    ]],
    ["kimi", [
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-1",
            "title": "mcp__teamrun__terminal_write",
            "kind": "other",
            "status": "pending",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "{\"terminal_id\":\"t-1\",\"keys\":\"made-up keys\"}"
                }
              }
            ]
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "options": [
            {
              "optionId": "approve_once",
              "name": "Approve once",
              "kind": "allow_once"
            },
            {
              "optionId": "approve_always",
              "name": "Approve for this session",
              "kind": "allow_always"
            },
            {
              "optionId": "reject",
              "name": "Reject",
              "kind": "reject_once"
            }
          ],
          "toolCall": {
            "toolCallId": "call-1",
            "title": "mcp__teamrun__terminal_write",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Requesting approval to Approve mcp__teamrun__terminal_write"
                }
              }
            ]
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "title": "mcp__teamrun__terminal_write",
            "kind": "other",
            "status": "in_progress",
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            },
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "{\"terminal_id\":\"t-1\",\"keys\":\"made-up keys\"}"
                }
              }
            ]
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Done."
                }
              }
            ],
            "rawOutput": "Done."
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-2",
            "title": "mcp__teamrun__browser_type",
            "kind": "other",
            "status": "pending",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "{\"reference\":\"e1\",\"text\":\"made-up text\"}"
                }
              }
            ]
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "options": [
            {
              "optionId": "approve_once",
              "name": "Approve once",
              "kind": "allow_once"
            },
            {
              "optionId": "approve_always",
              "name": "Approve for this session",
              "kind": "allow_always"
            },
            {
              "optionId": "reject",
              "name": "Reject",
              "kind": "reject_once"
            }
          ],
          "toolCall": {
            "toolCallId": "call-2",
            "title": "mcp__teamrun__browser_type",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Requesting approval to Approve mcp__teamrun__browser_type"
                }
              }
            ]
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "title": "mcp__teamrun__browser_type",
            "kind": "other",
            "status": "in_progress",
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            },
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "{\"reference\":\"e1\",\"text\":\"made-up text\"}"
                }
              }
            ]
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Done."
                }
              }
            ],
            "rawOutput": "Done."
          }
        }
      }
    ]],
    ["kilo", [
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-1",
            "title": "teamrun_terminal_write",
            "kind": "other",
            "status": "pending",
            "locations": [],
            "rawInput": {
              "mcpInput": {
                "terminal_id": "t-1",
                "keys": "made-up keys"
              }
            }
          },
          "options": [
            {
              "optionId": "once",
              "name": "Allow once",
              "kind": "allow_once"
            },
            {
              "optionId": "reject",
              "name": "Reject",
              "kind": "reject_once"
            }
          ]
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-1",
            "title": "teamrun_terminal_write",
            "kind": "other",
            "status": "pending",
            "locations": [],
            "rawInput": {}
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "in_progress",
            "kind": "other",
            "title": "teamrun_terminal_write",
            "locations": [],
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Done."
                }
              }
            ],
            "rawOutput": {
              "output": "Done.",
              "metadata": {
                "truncated": false,
                "approval": {
                  "source": "manual"
                }
              }
            }
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-2",
            "title": "teamrun_browser_type",
            "kind": "other",
            "status": "pending",
            "locations": [],
            "rawInput": {
              "mcpInput": {
                "reference": "e1",
                "text": "made-up text"
              }
            }
          },
          "options": [
            {
              "optionId": "once",
              "name": "Allow once",
              "kind": "allow_once"
            },
            {
              "optionId": "reject",
              "name": "Reject",
              "kind": "reject_once"
            }
          ]
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-2",
            "title": "teamrun_browser_type",
            "kind": "other",
            "status": "pending",
            "locations": [],
            "rawInput": {}
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "in_progress",
            "kind": "other",
            "title": "teamrun_browser_type",
            "locations": [],
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Done."
                }
              }
            ],
            "rawOutput": {
              "output": "Done.",
              "metadata": {
                "truncated": false,
                "approval": {
                  "source": "manual"
                }
              }
            }
          }
        }
      }
    ]],
    ["opencode", [
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-1",
            "title": "teamrun_terminal_write",
            "kind": "other",
            "status": "pending",
            "locations": [],
            "rawInput": {}
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-1",
            "title": "teamrun_terminal_write",
            "kind": "other",
            "status": "pending",
            "locations": [],
            "rawInput": {}
          },
          "options": [
            {
              "optionId": "once",
              "kind": "allow_once",
              "name": "Allow once"
            },
            {
              "optionId": "always",
              "kind": "allow_always",
              "name": "Always allow"
            },
            {
              "optionId": "reject",
              "kind": "reject_once",
              "name": "Reject"
            }
          ]
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "in_progress",
            "kind": "other",
            "title": "teamrun_terminal_write",
            "locations": [],
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Done."
                }
              }
            ],
            "rawOutput": {
              "output": "Done.",
              "metadata": {
                "truncated": false
              }
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-2",
            "title": "teamrun_browser_type",
            "kind": "other",
            "status": "pending",
            "locations": [],
            "rawInput": {}
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-2",
            "title": "teamrun_browser_type",
            "kind": "other",
            "status": "pending",
            "locations": [],
            "rawInput": {}
          },
          "options": [
            {
              "optionId": "once",
              "kind": "allow_once",
              "name": "Allow once"
            },
            {
              "optionId": "always",
              "kind": "allow_always",
              "name": "Always allow"
            },
            {
              "optionId": "reject",
              "kind": "reject_once",
              "name": "Reject"
            }
          ]
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "in_progress",
            "kind": "other",
            "title": "teamrun_browser_type",
            "locations": [],
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Done."
                }
              }
            ],
            "rawOutput": {
              "output": "Done.",
              "metadata": {
                "truncated": false
              }
            }
          }
        }
      }
    ]],
    ["vibe", [
      {
        "method": "session/update",
        "params": {
          "update": {
            "toolCallId": "call-1",
            "title": "mcp_teamrun.terminal_write",
            "kind": "other",
            "status": "in_progress",
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            },
            "_meta": {
              "tool_name": "mcp_teamrun.terminal_write",
              "effect_kind": "tool"
            },
            "sessionUpdate": "tool_call"
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-1"
          },
          "options": [
            {
              "optionId": "allow_once",
              "name": "Allow once",
              "kind": "allow_once"
            },
            {
              "optionId": "allow_always",
              "name": "Allow for remainder of this session (every mcp_teamrun.terminal_write call)",
              "kind": "allow_always"
            },
            {
              "optionId": "allow_always_permanent",
              "name": "Always allow (every mcp_teamrun.terminal_write call)",
              "kind": "allow_always"
            },
            {
              "optionId": "reject_once",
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
            "toolCallId": "call-1",
            "kind": "other",
            "status": "completed",
            "content": [
              {
                "content": {
                  "text": "Done.",
                  "type": "text"
                },
                "type": "content"
              },
              {
                "content": {
                  "text": "mcp_teamrun.terminal_write",
                  "type": "text"
                },
                "type": "content"
              }
            ],
            "rawOutput": {
              "type": "success",
              "content": [
                {
                  "type": "text",
                  "text": "Done."
                }
              ],
              "_meta": {
                "approval": {
                  "approvalSource": "user",
                  "approvalType": "ask",
                  "decision": "execute"
                }
              }
            },
            "_meta": {
              "tool_name": "mcp_teamrun.terminal_write",
              "effect_kind": "tool"
            },
            "sessionUpdate": "tool_call_update"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "toolCallId": "call-2",
            "title": "mcp_teamrun.browser_type",
            "kind": "other",
            "status": "in_progress",
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            },
            "_meta": {
              "tool_name": "mcp_teamrun.browser_type",
              "effect_kind": "tool"
            },
            "sessionUpdate": "tool_call"
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-2"
          },
          "options": [
            {
              "optionId": "allow_once",
              "name": "Allow once",
              "kind": "allow_once"
            },
            {
              "optionId": "allow_always",
              "name": "Allow for remainder of this session (every mcp_teamrun.browser_type call)",
              "kind": "allow_always"
            },
            {
              "optionId": "allow_always_permanent",
              "name": "Always allow (every mcp_teamrun.browser_type call)",
              "kind": "allow_always"
            },
            {
              "optionId": "reject_once",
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
            "toolCallId": "call-2",
            "kind": "other",
            "status": "completed",
            "content": [
              {
                "content": {
                  "text": "Done.",
                  "type": "text"
                },
                "type": "content"
              },
              {
                "content": {
                  "text": "mcp_teamrun.browser_type",
                  "type": "text"
                },
                "type": "content"
              }
            ],
            "rawOutput": {
              "type": "success",
              "content": [
                {
                  "type": "text",
                  "text": "Done."
                }
              ],
              "_meta": {
                "approval": {
                  "approvalSource": "user",
                  "approvalType": "ask",
                  "decision": "execute"
                }
              }
            },
            "_meta": {
              "tool_name": "mcp_teamrun.browser_type",
              "effect_kind": "tool"
            },
            "sessionUpdate": "tool_call_update"
          }
        }
      }
    ]],
    ["qwen", [
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-1",
            "status": "pending",
            "title": "ToolCall",
            "content": [],
            "locations": [],
            "kind": "other",
            "rawInput": {},
            "_meta": {
              "toolName": "tool_call",
              "provenance": "builtin",
              "phase": "preparing"
            }
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "options": [
            {
              "optionId": "proceed_once",
              "name": "Allow",
              "kind": "allow_once"
            },
            {
              "optionId": "proceed_once_and_switch_to_default",
              "name": "Switch to Default Mode and allow once (recommended)",
              "kind": "allow_once"
            },
            {
              "optionId": "cancel",
              "name": "Reject",
              "kind": "reject_once"
            }
          ],
          "toolCall": {
            "toolCallId": "call-1",
            "status": "pending",
            "title": "{\"terminal_id\":\"t-1\",\"keys\":\"made-up keys\"}",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Auto Mode couldn't classify this action (Classifier stage 1 unavailable). Review it manual"
                }
              }
            ],
            "locations": [],
            "kind": "other",
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            },
            "_meta": {
              "toolName": "mcp__teamrun__terminal_write"
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "in_progress",
            "title": "terminal_write (teamrun MCP Server): {\"terminal_id\":\"t-1\",\"keys\":\"made-up keys\"}",
            "content": [],
            "locations": [],
            "kind": "other",
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            },
            "_meta": {
              "toolName": "mcp__teamrun__terminal_write",
              "provenance": "mcp",
              "serverId": "teamrun",
              "startedAt": 1798327128607
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Done."
                }
              }
            ],
            "_meta": {
              "toolName": "mcp__teamrun__terminal_write",
              "provenance": "mcp",
              "serverId": "teamrun",
              "startedAt": 1798327128607,
              "durationMs": 22
            },
            "rawOutput": "Done."
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-2",
            "status": "pending",
            "title": "ToolCall",
            "content": [],
            "locations": [],
            "kind": "other",
            "rawInput": {},
            "_meta": {
              "toolName": "tool_call",
              "provenance": "builtin",
              "phase": "preparing"
            }
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "options": [
            {
              "optionId": "proceed_once",
              "name": "Allow",
              "kind": "allow_once"
            },
            {
              "optionId": "proceed_once_and_switch_to_default",
              "name": "Switch to Default Mode and allow once (recommended)",
              "kind": "allow_once"
            },
            {
              "optionId": "cancel",
              "name": "Reject",
              "kind": "reject_once"
            }
          ],
          "toolCall": {
            "toolCallId": "call-2",
            "status": "pending",
            "title": "{\"reference\":\"e1\",\"text\":\"made-up text\"}",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Auto Mode couldn't classify this action (Classifier stage 1 unavailable). Review it manual"
                }
              }
            ],
            "locations": [],
            "kind": "other",
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            },
            "_meta": {
              "toolName": "mcp__teamrun__browser_type"
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "in_progress",
            "title": "browser_type (teamrun MCP Server): {\"reference\":\"e1\",\"text\":\"made-up text\"}",
            "content": [],
            "locations": [],
            "kind": "other",
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            },
            "_meta": {
              "toolName": "mcp__teamrun__browser_type",
              "provenance": "mcp",
              "serverId": "teamrun",
              "startedAt": 1798327128638
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Done."
                }
              }
            ],
            "_meta": {
              "toolName": "mcp__teamrun__browser_type",
              "provenance": "mcp",
              "serverId": "teamrun",
              "startedAt": 1798327128638,
              "durationMs": 6
            },
            "rawOutput": "Done."
          }
        }
      }
    ]],
    ["opencode2", [
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-1",
            "name": "execute",
            "title": "execute",
            "kind": "other",
            "status": "pending",
            "locations": [],
            "rawInput": {}
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "in_progress",
            "kind": "other",
            "title": "execute",
            "locations": [],
            "rawInput": {
              "code": "return await tools.teamrun.terminal_write({\"terminal_id\":\"t-1\",\"keys\":\"made-up keys\"});"
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "in_progress",
            "kind": "other",
            "title": "execute",
            "locations": [],
            "rawInput": {
              "code": "return await tools.teamrun.terminal_write({\"terminal_id\":\"t-1\",\"keys\":\"made-up keys\"});"
            }
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-1",
            "name": "execute",
            "title": "execute",
            "kind": "other",
            "status": "pending",
            "locations": [],
            "rawInput": {
              "code": "return await tools.teamrun.terminal_write({\"terminal_id\":\"t-1\",\"keys\":\"made-up keys\"});"
            }
          },
          "options": [
            {
              "optionId": "once",
              "kind": "allow_once",
              "name": "Allow once"
            },
            {
              "optionId": "always",
              "kind": "allow_always",
              "name": "Always allow"
            },
            {
              "optionId": "reject",
              "kind": "reject_once",
              "name": "Reject"
            }
          ]
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "completed",
            "locations": [],
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Done."
                }
              }
            ],
            "rawOutput": {
              "metadata": {
                "toolCalls": [
                  {
                    "tool": "teamrun.terminal_write",
                    "status": "completed",
                    "input": {
                      "terminal_id": "t-1",
                      "keys": "made-up keys"
                    }
                  }
                ],
                "truncated": false
              }
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-2",
            "name": "execute",
            "title": "execute",
            "kind": "other",
            "status": "pending",
            "locations": [],
            "rawInput": {}
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "in_progress",
            "kind": "other",
            "title": "execute",
            "locations": [],
            "rawInput": {
              "code": "return await tools.teamrun.browser_type({\"reference\":\"e1\",\"text\":\"made-up text\"});"
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "in_progress",
            "kind": "other",
            "title": "execute",
            "locations": [],
            "rawInput": {
              "code": "return await tools.teamrun.browser_type({\"reference\":\"e1\",\"text\":\"made-up text\"});"
            }
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-2",
            "name": "execute",
            "title": "execute",
            "kind": "other",
            "status": "pending",
            "locations": [],
            "rawInput": {
              "code": "return await tools.teamrun.browser_type({\"reference\":\"e1\",\"text\":\"made-up text\"});"
            }
          },
          "options": [
            {
              "optionId": "once",
              "kind": "allow_once",
              "name": "Allow once"
            },
            {
              "optionId": "always",
              "kind": "allow_always",
              "name": "Always allow"
            },
            {
              "optionId": "reject",
              "kind": "reject_once",
              "name": "Reject"
            }
          ]
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "completed",
            "locations": [],
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "Done."
                }
              }
            ],
            "rawOutput": {
              "metadata": {
                "toolCalls": [
                  {
                    "tool": "teamrun.browser_type",
                    "status": "completed",
                    "input": {
                      "reference": "e1",
                      "text": "made-up text"
                    }
                  }
                ],
                "truncated": false
              }
            }
          }
        }
      }
    ]],
    ["fx", [
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-1",
            "name": "mcp_teamrun_terminal_write",
            "title": "terminal_write",
            "kind": "other",
            "status": "pending",
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            },
            "_meta": {
              "fx": {
                "toolCall": {
                  "internal": false,
                  "mcp": {
                    "server": "teamrun",
                    "tool": "terminal_write"
                  }
                }
              }
            }
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-1",
            "name": "mcp_teamrun_terminal_write",
            "title": "Teamrun to terminal write",
            "kind": "other",
            "status": "pending",
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            }
          },
          "options": [
            {
              "optionId": "allow_once",
              "name": "Allow once",
              "kind": "allow_once"
            },
            {
              "optionId": "allow_always",
              "name": "Allow for this session",
              "kind": "allow_always"
            },
            {
              "optionId": "reject_once",
              "name": "Reject",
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
            "toolCallId": "call-1",
            "status": "in_progress"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "{\"server\":\"teamrun\",\"tool\":\"mcp_teamrun_terminal_write\",\"result\":{\"content\":[{\"type\":\"text\",\"text\":\"Done.\"}],\"isError\":false}}"
                }
              }
            ]
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-2",
            "name": "mcp_teamrun_browser_type",
            "title": "browser_type",
            "kind": "other",
            "status": "pending",
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            },
            "_meta": {
              "fx": {
                "toolCall": {
                  "internal": false,
                  "mcp": {
                    "server": "teamrun",
                    "tool": "browser_type"
                  }
                }
              }
            }
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-2",
            "name": "mcp_teamrun_browser_type",
            "title": "Teamrun to browser type",
            "kind": "other",
            "status": "pending",
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            }
          },
          "options": [
            {
              "optionId": "allow_once",
              "name": "Allow once",
              "kind": "allow_once"
            },
            {
              "optionId": "allow_always",
              "name": "Allow for this session",
              "kind": "allow_always"
            },
            {
              "optionId": "reject_once",
              "name": "Reject",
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
            "toolCallId": "call-2",
            "status": "in_progress"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "{\"server\":\"teamrun\",\"tool\":\"mcp_teamrun_browser_type\",\"result\":{\"content\":[{\"type\":\"text\",\"text\":\"Done.\"}],\"isError\":false}}"
                }
              }
            ]
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-3",
            "name": "mcp_teamrun_browser_type",
            "title": "browser_type",
            "kind": "other",
            "status": "pending",
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            },
            "_meta": {
              "fx": {
                "toolCall": {
                  "internal": false,
                  "mcp": {
                    "server": "teamrun",
                    "tool": "browser_type"
                  }
                }
              }
            }
          }
        }
      },
      {
        "id": "1",
        "method": "session/request_permission",
        "params": {
          "toolCall": {
            "toolCallId": "call-3",
            "name": "mcp_teamrun_browser_type",
            "title": "Teamrun to browser type",
            "kind": "other",
            "status": "pending",
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            }
          },
          "options": [
            {
              "optionId": "allow_once",
              "name": "Allow once",
              "kind": "allow_once"
            },
            {
              "optionId": "allow_always",
              "name": "Allow for this session",
              "kind": "allow_always"
            },
            {
              "optionId": "reject_once",
              "name": "Reject",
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
            "toolCallId": "call-3",
            "status": "in_progress"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-3",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "{\"server\":\"teamrun\",\"tool\":\"mcp_teamrun_browser_type\",\"result\":{\"content\":[{\"type\":\"text\",\"text\":\"Done.\"}],\"isError\":false}}"
                }
              }
            ]
          }
        }
      }
    ]],
    ["sigit", [
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-1",
            "title": "teamrun · terminal_write",
            "name": "mcp__teamrun__terminal_write",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "```json\n{\n  \"terminal_id\": \"t-1\",\n  \"keys\": \"made-up keys\"\n}\n```"
                }
              }
            ],
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "in_progress",
            "title": "teamrun · terminal_write"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-1",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "```\nDone.\n```"
                }
              }
            ],
            "rawOutput": "Done."
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call",
            "toolCallId": "call-2",
            "title": "teamrun · browser_type",
            "name": "mcp__teamrun__browser_type",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "```json\n{\n  \"reference\": \"e1\",\n  \"text\": \"made-up text\"\n}\n```"
                }
              }
            ],
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            }
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "in_progress",
            "title": "teamrun · browser_type"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "sessionUpdate": "tool_call_update",
            "toolCallId": "call-2",
            "status": "completed",
            "content": [
              {
                "type": "content",
                "content": {
                  "type": "text",
                  "text": "```\nDone.\n```"
                }
              }
            ],
            "rawOutput": "Done."
          }
        }
      }
    ]],
    ["fast-agent", [
      {
        "method": "session/update",
        "params": {
          "update": {
            "toolCallId": "call-1",
            "title": "teamrun/terminal_write",
            "kind": "edit",
            "status": "pending",
            "content": [],
            "sessionUpdate": "tool_call"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "toolCallId": "call-1",
            "status": "pending",
            "title": "teamrun/terminal_write",
            "sessionUpdate": "tool_call_update"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "toolCallId": "call-1",
            "kind": "edit",
            "status": "in_progress",
            "title": "teamrun/terminal_write",
            "content": [],
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            },
            "sessionUpdate": "tool_call_update"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "toolCallId": "call-1",
            "status": "completed",
            "title": "teamrun/terminal_write",
            "content": [
              {
                "content": {
                  "text": "Done.",
                  "type": "text"
                },
                "type": "content"
              }
            ],
            "rawInput": {
              "terminal_id": "t-1",
              "keys": "made-up keys"
            },
            "rawOutput": "Done.",
            "sessionUpdate": "tool_call_update"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "toolCallId": "call-2",
            "title": "teamrun/browser_type",
            "kind": "other",
            "status": "pending",
            "content": [],
            "sessionUpdate": "tool_call"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "toolCallId": "call-2",
            "status": "pending",
            "title": "teamrun/browser_type",
            "sessionUpdate": "tool_call_update"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "toolCallId": "call-2",
            "kind": "other",
            "status": "in_progress",
            "title": "teamrun/browser_type",
            "content": [],
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            },
            "sessionUpdate": "tool_call_update"
          }
        }
      },
      {
        "method": "session/update",
        "params": {
          "update": {
            "toolCallId": "call-2",
            "status": "completed",
            "title": "teamrun/browser_type",
            "content": [
              {
                "content": {
                  "text": "Done.",
                  "type": "text"
                },
                "type": "content"
              }
            ],
            "rawInput": {
              "reference": "e1",
              "text": "made-up text"
            },
            "rawOutput": "Done.",
            "sessionUpdate": "tool_call_update"
          }
        }
      }
    ]]
  ]);
}
