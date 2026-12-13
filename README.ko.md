# opct-workflow-builder

[English](README.md) · **한국어**

## 설치

명령 한 줄로 Claude Code, Codex, Gemini CLI, Cursor, OpenCode, GitHub Copilot 등 스킬을 읽는 도구 전체에 설치돼요.

```bash
git clone https://github.com/kimsihyun1231/opct-workflow-builder.git ~/.agents/skills/opct-workflow-builder && mkdir -p ~/.claude/skills && ln -sfn ~/.agents/skills/opct-workflow-builder ~/.claude/skills/opct-workflow-builder
```

- `~/.agents/skills/`는 Codex, Gemini CLI, Cursor, OpenCode, Copilot 등이 함께 읽는 스킬 폴더예요.
- Claude Code는 `~/.claude/skills/`를 읽어서, 거기에 링크를 하나 만들어요.
- 도구를 다시 열고 "OPCT 워크플로우 만들어 줘"라고 하면 돼요.

업데이트:

```bash
git -C ~/.agents/skills/opct-workflow-builder pull
```

[OPCT](https://opct.ai)(CONNECT AI LAB의 AI 직원 앱)에서 바로 가져와 쓸 수 있는 **워크플로우 JSON**을 만들어 주는 스킬이에요. [Claude Code](https://claude.com/claude-code), Codex, Gemini CLI, Cursor 같은 AI 코딩 도구에서 써요.

"매일 아침 메일 정리해서 보고해 줘"처럼 말로 요청하면 이렇게 해요.

1. **필요한 걸 물어봐요.** 언제 시작할지, 결과를 어디에 둘지, 어느 기기에서 돌릴지, 어떤 ELDO 프로필을 쓸지 같은 것들이에요.
2. **기기 스펙에 맞춰 설계해요.** 직렬로 돌릴 것과 병렬로 돌릴 것을 정하고, 노드는 필요한 만큼만 써요.
3. **OPCT 앱의 검사 코드로 JSON을 검사해요.**
4. **블라인드 검사를 해요.** 설계 과정을 모르는 새 검사자가 결과물만 보고 확인해요.

> CONNECT AI LAB의 공식 도구가 아니에요. OPCT 앱 코드는 포함하지 않고, 설치된 OPCT 앱의 검사 코드를 실행할 때 불러서 써요.

## 이렇게 만들어져요

### 쇼케이스: 기기 3대로 돌리는 AI 콘텐츠 공장

한 문장으로 노드 21개짜리 워크플로우가 나와요. 스킬이 만든 걸 OPCT에 그대로 가져온 화면이에요.

![OPCT의 AI 콘텐츠 공장 워크플로우: 07:00 트리거가 맥북 프로, 맥미니, 윈도우 PC에서 트렌드 에이전트 3개를 동시에 돌리고, 편집장이 주제를 고르고, 작성 에이전트 4개가 동시에 돌고, 팩트체크, 폰 승인, 네이버 임시저장, 아침 브리핑으로 이어져요](docs/images/showcase-workflow.png)

**요청:** "매일 아침 AI 트렌드를 모아서 블로그·쓰레드·숏츠·썸네일까지 만들어 줘. 연결된 기기 3대 다 써."

검사기가 보여 주는 실행 순서예요. `∥`는 동시에 실행돼요.

```
1. X·스레드 트렌드 (맥북 프로, ELDO)  ∥  유튜브 트렌드 (맥미니, ELDO)  ∥  AI 뉴스 브리핑 (윈도우 PC)
2. 편집장 · 오늘의 주제 (맥북 프로)
3. 네이버 블로그 초안 (맥북 프로)  ∥  쓰레드 글 5개 (맥미니)  ∥  숏츠 대본 60초 (윈도우 PC)  ∥  썸네일 이미지 (맥북 프로, 이미지 스킬)
4. 팩트체크 (맥북 프로)
5. 폰으로 승인
6. 네이버 임시저장 (맥북 프로, ELDO, 임시저장만)
최대 동시 실행: 4개
```

스킬이 정한 것과 이유예요.

- **펼쳤다 모으기:** 조사 3개를 동시에 돌리고, 편집장 하나가 주제를 고르고, 작성 4개를 다시 동시에 돌려요. 각 단계는 꼭 필요한 결과만 기다려요.
- **기기별 배치:** 한 단계에서 기기마다 에이전트를 1개씩만 둬서 동시 실행 한도를 넘지 않아요. ELDO 일은 프로필을 아는 기기에만 둬요.
- **공유 노드:** Claude Model 노드 1개, 기기마다 Machine 노드 1개를 만들어 쓰는 에이전트에 모두 연결해요.
- **전용 ELDO 노드:** 맥과 맥미니의 ELDO 노드를 `dedicated`로 둬서, OPCT Check 자동 수정이 브라우저 하나로 합쳐 버리지 않게 해요.
- **맞는 곳에만 스킬:** 썸네일 에이전트에만 설치된 이미지 스킬을 붙여요.
- **안전:** 아무것도 발행하지 않아요. 폰으로 승인한 뒤에도 마지막 에이전트는 네이버에 임시저장만 해요.
- **폴더 하나:** 모든 초안이 `~/Documents/OPCT/콘텐츠 공장`에 `{{date}}-{{title}}.md`로 쌓여요.
- **블라인드 검사:** 첫 검사자는 "수정 필요"라고 했어요(팩트체크가 이미지까지 검사하게 되어 있었고, PC의 ELDO 프로필은 확인된 적이 없었음). 고친 뒤 새 검사자가 통과시켰어요.

파일은 [examples/ai-content-factory.json](examples/ai-content-factory.json)이에요. 공개용이라 맥미니와 PC의 Machine 노드는 `auto`로 되어 있어요. 가져온 뒤 각 노드를 눌러 내 기기를 고르세요. 사진의 기기 이름은 흐리게 처리했어요.

### 간단한 예: 노드 하나하나 보기

![OPCT의 매일 메일 보고 워크플로우: 트리거, ELDO, Claude 모델, 기기 노드가 에이전트 하나에 연결되고, 에이전트가 브리핑과 폴더로 결과를 보내요](docs/images/gmail-workflow.png)

**요청:** "매일 내 구글 메일 온거 정리해서 보고해 줘"
**질문에 대한 답:** 아침 8시, 브리핑 + 폴더 저장, ELDO 프로필 Main, 이 맥 + Claude

| 노드 | 종류 | 스킬이 정한 것 |
|---|---|---|
| 매일 08:00 | `trigger` | 매일 08:00에 시작 |
| Gmail · Main | `eldo` | ELDO의 **Main** 프로필로 mail.google.com을 읽기 전용으로 열어요. OPCT에 프로필 칸이 없어서 노드 설명에 프로필을 적어요. |
| 메일 정리 보고 | `agent` | 에이전트 하나가 다 해요. 최근 24시간 메일을 읽고, 5가지로 분류하고, 보고서를 써요. 나누면 실패할 곳만 늘어나요. |
| Claude | `model` | 공유 Model 노드 1개 |
| 이 맥북 (M2 Pro 32GB) | `machine` | `machineId: "local"` (이 맥) |
| Briefing | `output` | OPCT 브리핑에 보고서가 떠요 |
| 메일 보고 폴더 | `folder` (쓰기) | OPCT가 에이전트의 최종 답변을 `{{date}}-메일보고.md`로 저장해요. 에이전트가 파일을 또 저장하면 `-2` 파일이 생겨서, 직접 저장하지 말라고 prompt에 적어요. |

전체 파일은 [examples/gmail-daily-report.json](examples/gmail-daily-report.json)에 있어요. 구조는 이래요.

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

여기서는 Briefing·폴더 노드와 그 연결선을 뺐어요. 예시 파일에는 다 있어요. 파일을 넘기기 전에 스킬이 검사기를 돌려요.

```
# 검사: 매일 구글 메일 정리 보고
노드 7개 (실행 1 · 에이전트 1 · Model 1 · Machine 1) · 연결선 6개
OPCT Check 점수: 100 (ready)

## 실행 순서 (같은 단계 = 동시에 실행)
1. 메일 정리 보고(agent) [eldo:Gmail · Main, model:Claude, machine:이 맥북 (M2 Pro 32GB), folder:메일 보고 폴더]
최대 동시 실행: 1개

결과: 통과
```

## 주요 기능

- **의도 파악:** 애매하면 만들기 전에 질문을 모아서 한 번에 물어요.
- **공유 노드:** Model·Machine 노드는 설정이나 기기마다 하나만 만들고, 그걸 쓰는 에이전트에 모두 연결해요.
- **연결 기기 활용:**
  - OPCT 호스트에 연결된 기기(맥미니, 윈도우 PC 등)의 칩, 메모리, CLI, 로컬 모델, ELDO 상태, 동시 실행 한도를 읽어요.
  - 어떤 기기를 쓸지 물어봐요.
  - 무거운 일은 센 기기로 보내고, 동시에 도는 에이전트가 기기 한도를 넘지 않게 나눠요.
  - Machine 노드에 실제 기기 id를 넣어서, 가져오자마자 그 기기로 잡혀요.
- **ELDO 프로필:**
  - 이 맥의 ELDO 프로필을 읽어서 어떤 계정으로 할지 물어봐요.
  - 없는 프로필은 검사에서 잡아요. 없는 프로필이면 ELDO가 Main으로 바꾸지 않고 `CAB_NO_PROFILE`로 멈춰요.
  - OPCT Check 자동 수정이 하나로 합쳐 버릴 ELDO 노드도 잡아요.
- **스킬 연결:** 설치된 Claude 스킬 중 맞는 것만 붙여요. OPCT 직원이 기본으로 가진 스킬과 겹치는 건 넣지 않아요.
- **안전:**
  - 발행·전송·결제·삭제 앞에는 사람 확인을 둬요.
  - 로그인은 사람에게 넘겨요.
  - OPCT의 대표 전용 API는 우회하지 않아요.

## 필요한 것

- macOS에 설치된 [OPCT](https://opct.ai) 앱 (`/Applications/OPCT.app`)
- 스킬을 지원하는 AI 코딩 도구 (Claude Code, Codex, Gemini CLI, Cursor, OpenCode 등)
- Node.js 18 이상
- Git

## 쓰는 법

### 1. (선택) 연결된 기기 목록 저장

OPCT의 기기 목록은 대표 전용이라 스킬이 직접 읽지 않아요. 아래 명령을 **직접** 한 번 실행해 주세요. 기기 정보만 저장되고, 보안 토큰과 합류 명령은 저장되지 않아요.

```bash
/Applications/OPCT.app/Contents/Resources/node/bin/node /Applications/OPCT.app/Contents/Resources/app/bin/connect-ai-hq.mjs nodes --json | node ~/.agents/skills/opct-workflow-builder/scripts/check-workflow.mjs --save-nodes
```

기기를 새로 연결하거나 빼면 다시 실행하세요.

### 2. 워크플로우 요청

쓰는 AI 코딩 도구에 하고 싶은 일을 말하면 돼요. 예시예요.

- 매일 아침 8시에 구글 메일 정리해서 보고하는 OPCT 워크플로우 만들어 줘
- 뉴스 사이트 4곳 동시에 요약하고 브리핑 하나로 합쳐 줘. 연결된 기기 다 써서 빠르게

### 3. OPCT로 가져오기

1. OPCT 워크플로우 화면 오른쪽 위 `⋯` → **JSON 가져오기**를 누르고 파일을 골라요. 파일을 캔버스에 끌어다 놓아도 돼요.
2. `⋯` → **Check**를 누르고 ▶ **Run**으로 실행해요.
3. 예약 실행을 하려면 **Add to Routine**을 눌러요. 요일 기본값이 월~금이라 주말에도 돌리려면 토·일을 켜야 해요.

## 검사 도구만 쓰기

```bash
node scripts/check-workflow.mjs --env
```

이 맥 스펙, 연결 기기, ELDO 프로필, OPCT 직원, 설치된 스킬을 보여 줘요.

```bash
node scripts/check-workflow.mjs my-workflow.json --layout
```

JSON을 검사하고, 노드 좌표를 OPCT 자동 배치로 정리해요.

OPCT 앱 경로가 다르면 `OPCT_APP_LIB` 환경 변수로 `lib/` 폴더를 지정하세요.

## 폴더 구조

```
SKILL.md                      스킬 본문 (진행 순서, 블라인드 검사 틀)
references/node-reference.md  노드 종류, config 필드, 연결 규칙
references/design-patterns.md 다섯 블록 패턴, 기기별 직렬·병렬, 기기 배치
scripts/check-workflow.mjs    검사기
examples/                     예시 워크플로우 JSON
docs/images/                  화면 사진
evals/                        스킬 시험 사례
```

## 라이선스

[MIT](LICENSE)
