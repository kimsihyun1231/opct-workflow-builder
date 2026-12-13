# opct-workflow-builder

**English** · [한국어](README.ko.md)

## Install

One command installs it globally for Claude Code, Codex, Gemini CLI, Cursor, OpenCode, GitHub Copilot and other tools that read Agent Skills:

```bash
git clone https://github.com/kimsihyun1231/opct-workflow-builder.git ~/.agents/skills/opct-workflow-builder && mkdir -p ~/.claude/skills && ln -sfn ~/.agents/skills/opct-workflow-builder ~/.claude/skills/opct-workflow-builder
```

- `~/.agents/skills/` is the shared skills folder that Codex, Gemini CLI, Cursor, OpenCode, Copilot and others read.
- Claude Code reads `~/.claude/skills/`, so the command adds a link there.
- Restart your tool, then ask: "OPCT 워크플로우 만들어 줘" (Make me an OPCT workflow).

Update:

```bash
git -C ~/.agents/skills/opct-workflow-builder pull
```

An agent skill for [Claude Code](https://claude.com/claude-code), Codex, Gemini CLI, Cursor and other AI coding tools. It turns a plain request into a **workflow JSON** you can import straight into [OPCT](https://opct.ai), the AI-employee app by CONNECT AI LAB.

Say something like *"Every morning at 8, sort my Gmail and send me a report"*, and the skill:

1. **Asks what it needs to know.** When to start, where results go, which devices to use, which ELDO browser profile to use.
2. **Designs for your hardware.** It decides what runs in series and what runs in parallel, and keeps the node count as small as possible.
3. **Checks the JSON with OPCT's own validator.**
4. **Runs a blind review.** A fresh reviewer who never saw the design reasoning checks the result.

> This is not an official CONNECT AI LAB tool. It contains no OPCT code; it loads the validator from your installed OPCT app at run time.
>
> The skill's instructions and its replies are in Korean.

## What it builds

### Showcase: an AI content factory on 3 devices

One sentence in, 21 nodes out. The skill made this workflow, and this is it imported into OPCT as-is:

![AI content factory workflow in OPCT: a 07:00 trigger starts three trend agents in parallel on a MacBook Pro, a Mac mini and a Windows PC, an editor agent picks the topic, four writer agents run in parallel, then a fact check, phone approval, Naver draft save and a morning briefing](docs/images/showcase-workflow.png)

**Request:** "매일 아침 AI 트렌드를 모아서 블로그·쓰레드·숏츠·썸네일까지 만들어 줘. 연결된 기기 3대 다 써." (Every morning, gather AI trends and make a blog post, Threads posts, a Shorts script and a thumbnail. Use all 3 connected devices.)

The checker's run order (`∥` = runs at the same time):

```
1. X·스레드 트렌드 (MacBook Pro, ELDO)  ∥  유튜브 트렌드 (Mac mini, ELDO)  ∥  AI 뉴스 브리핑 (Windows PC)
2. 편집장 · 오늘의 주제 (MacBook Pro)
3. 네이버 블로그 초안 (MacBook Pro)  ∥  쓰레드 글 5개 (Mac mini)  ∥  숏츠 대본 60초 (Windows PC)  ∥  썸네일 이미지 (MacBook Pro, image skill)
4. 팩트체크 (MacBook Pro)
5. 폰으로 승인 (approve on your phone)
6. 네이버 임시저장 (MacBook Pro, ELDO, save as draft only)
최대 동시 실행: 4개
```

What the skill decided, and why:

- **Fan-out, then fan-in.** Three research agents run in parallel, one editor picks a single topic, then four writers run in parallel again. Each stage only waits for what it really needs.
- **Placed by device.** Each device gets at most one agent per stage, under its concurrency limit. ELDO work stays on the devices whose ELDO profiles are known.
- **Shared nodes.** One Claude Model node and one Machine node per device, wired to every agent that uses them.
- **Dedicated ELDO nodes.** The Mac's and the mini's ELDO nodes are `dedicated`, so OPCT's Check auto-fix doesn't merge them into one browser.
- **A skill where it fits.** Only the thumbnail agent gets the installed image skill.
- **Safe by default.** Nothing is published. You approve on your phone, and the last agent only saves a Naver draft.
- **One folder.** Every draft lands in `~/Documents/OPCT/콘텐츠 공장` as `{{date}}-{{title}}.md`.
- **Blind review.** The first reviewer said "needs fixes" (the fact checker was asked to check an image, and an ELDO node on the PC used a profile nobody had confirmed). After the fixes, a second, fresh reviewer passed it.

File: [examples/ai-content-factory.json](examples/ai-content-factory.json). In this public copy the Mac mini and PC Machine nodes are `auto`. After import, click each one and pick your device. Device names in the screenshot are blurred.

### A simple one, node by node

![A daily Gmail report workflow in OPCT: trigger, ELDO, Claude model and machine nodes feed one agent, which outputs to a briefing and a folder](docs/images/gmail-workflow.png)

**Request:** "매일 내 구글 메일 온거 정리해서 보고해 줘" (Every day, sort the mail I got and report it.)
**Follow-up answers:** 8 AM, briefing + folder, ELDO profile "Main", this Mac + Claude.

| Node | Type | What the skill decided |
|---|---|---|
| 매일 08:00 | `trigger` | Daily at 08:00 |
| Gmail · Main | `eldo` | Opens mail.google.com in the **Main** ELDO profile, read-only. The profile is written into the node's instructions, because OPCT has no profile field. |
| 메일 정리 보고 | `agent` | One agent does the whole job: read the last 24 hours, sort into 5 categories, write the report. Splitting it would only add failure points. |
| Claude | `model` | One shared Model node |
| 이 맥북 (M2 Pro 32GB) | `machine` | `machineId: "local"` (this Mac) |
| Briefing | `output` | The report shows up in OPCT's briefing |
| 메일 보고 폴더 | `folder` (write) | OPCT saves the agent's final answer as `{{date}}-메일보고.md`. The prompt tells the agent **not** to save the file too, which would create `-2` duplicates. |

The full file is [examples/gmail-daily-report.json](examples/gmail-daily-report.json). Its shape:

```json
{
  "format": "opct-workflow-v1",
  "name": "매일 구글 메일 정리 보고",
  "workflow": {
    "nodes": [
      { "id": "n_start", "type": "trigger", "config": { "kind": "daily", "time": "08:00" } },
      { "id": "n_mail",  "type": "agent",   "config": { "agentId": "desktop-ops", "prompt": "..." } },
      { "id": "n_eldo",  "type": "eldo",    "config": { "spaceMode": "shared", "url": "https://mail.google.com",
                                                        "instructions": "반드시 ELDO 프로필 \"Main\"으로 ..." } },
      { "id": "n_model", "type": "model",   "config": { "modelId": "claude" } },
      { "id": "n_mac",   "type": "machine", "config": { "machineId": "local" } }
    ],
    "edges": [
      { "from": "n_start", "to": "n_mail" },
      { "from": "n_eldo",  "to": "n_mail" },
      { "from": "n_model", "to": "n_mail" },
      { "from": "n_mac",   "to": "n_mail" }
    ]
  }
}
```

The output, folder nodes and their edges are left out here; the example file has them. Before handing the file over, the skill runs its checker:

```
# 검사: 매일 구글 메일 정리 보고
노드 7개 (실행 1 · 에이전트 1 · Model 1 · Machine 1) · 연결선 6개
OPCT Check 점수: 100 (ready)

## 실행 순서 (같은 단계 = 동시에 실행)
1. 메일 정리 보고(agent) [eldo:Gmail · Main, model:Claude, machine:이 맥북 (M2 Pro 32GB), folder:메일 보고 폴더]
최대 동시 실행: 1개

결과: 통과
```

## Features

- **Gets the intent right.** When something is unclear, it collects its questions and asks them once, before building.
- **Shares nodes.** It makes one Model node and one Machine node per setting or device, and wires each to every agent that uses it.
- **Uses your connected devices.**
  - It reads the devices joined to your OPCT host (Mac mini, Windows PC, and so on): chip, memory, CLIs, local models, ELDO state, concurrency limit.
  - It asks which devices to use.
  - It sends heavy jobs to the strongest device and spreads parallel agents so no device goes over its limit.
  - It puts the real device id in each Machine node, so OPCT picks the right device on import.
- **Handles ELDO profiles.**
  - It reads this Mac's ELDO profiles and asks which account to use.
  - The checker catches a profile that doesn't exist (ELDO stops with `CAB_NO_PROFILE` instead of falling back to Main).
  - It also catches ELDO nodes that OPCT's Check auto-fix would merge into one profile.
- **Picks skills.** It attaches installed Claude skills only where they fit, and skips ones the OPCT employee already has by default.
- **Stays safe.**
  - It puts a human approval step before publishing, sending, paying or deleting.
  - It hands logins to the human.
  - It never bypasses OPCT's owner-only API.

## Requirements

- The [OPCT](https://opct.ai) app on macOS (`/Applications/OPCT.app`)
- An AI coding tool that supports skills (Claude Code, Codex, Gemini CLI, Cursor, OpenCode, and so on)
- Node.js 18 or later
- Git

## Usage

### 1. (Optional) Save your connected devices

OPCT only lets the owner read the device list, so the skill doesn't read it itself. Run this **yourself** once. It saves device info only; the security token and join command are discarded.

```bash
/Applications/OPCT.app/Contents/Resources/node/bin/node /Applications/OPCT.app/Contents/Resources/app/bin/connect-ai-hq.mjs nodes --json | node ~/.agents/skills/opct-workflow-builder/scripts/check-workflow.mjs --save-nodes
```

Run it again whenever you add or remove a device.

### 2. Ask for a workflow

Tell your AI coding tool what you want. For example:

- 매일 아침 8시에 구글 메일 정리해서 보고하는 OPCT 워크플로우 만들어 줘 (A workflow that sorts my Gmail and reports every morning at 8)
- 뉴스 사이트 4곳 동시에 요약하고 브리핑 하나로 합쳐 줘. 연결된 기기 다 써서 빠르게 (Summarize 4 news sites in parallel and merge them into one briefing, using all connected devices)

### 3. Import into OPCT

1. In OPCT's workflow screen, open `⋯` → **JSON 가져오기** (Import JSON) and pick the file. You can also drag the file onto the canvas.
2. Open `⋯` → **Check**, then press ▶ **Run**.
3. For scheduled runs, press **Add to Routine**. The routine dialog only selects Mon–Fri by default, so turn on Sat and Sun if you want it every day.

## Using the checker on its own

```bash
node scripts/check-workflow.mjs --env
```

Shows this Mac's specs, connected devices, ELDO profiles, OPCT employees and installed skills.

```bash
node scripts/check-workflow.mjs my-workflow.json --layout
```

Checks a workflow JSON and tidies node positions with OPCT's auto-layout.

If OPCT is installed somewhere else, point `OPCT_APP_LIB` at its `lib/` folder.

## Layout

```
SKILL.md                      The skill: steps and the blind-review template
references/node-reference.md  Node types, config fields, wiring rules
references/design-patterns.md Five building blocks, serial vs parallel, device placement
scripts/check-workflow.mjs    Checker
examples/                     Example workflow JSON
docs/images/                  Screenshots
evals/                        Test cases for the skill
```

## License

[MIT](LICENSE)
