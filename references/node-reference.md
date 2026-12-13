# OPCT 워크플로우 JSON 레퍼런스

OPCT v3.0 코드(`/Applications/OPCT.app/Contents/Resources/app/lib/workflow-dag.mjs`)를 읽고 정리한 내용이다. 앱이 업데이트되면 달라질 수 있다. 의심스러우면 그 파일의 `sanitizeNodeConfig`, `WORKFLOW_TEMPLATES`를 다시 읽는다.

## 목차
1. 파일 형식
2. 노드 종류와 config
3. 연결선 규칙
4. 최소 예시

## 1. 파일 형식

```json
{
  "format": "opct-workflow-v1",
  "name": "워크플로우 이름 (80자)",
  "desc": "한 줄 설명 (240자)",
  "mode": "dag",
  "prompt": "워크플로우 전체 목표 (2000자, 선택)",
  "workflow": { "nodes": [ ... ], "edges": [ ... ] }
}
```

- 노드는 최대 120개, 연결선은 최대 360개다. 에이전트 노드가 최소 1개 있어야 한다. 고리(cycle)는 만들 수 없다.
- 노드 `id`: 영문, 숫자, `_`, `-`만 쓴다. 36자 이내.
- `label`: 48자 이내. 화면에 보이는 이름이라 한국어로 짧게 쓴다.
- `x`, `y`: 좌표. 대충 넣고 `check-workflow.mjs --layout`으로 정리한다.

## 2. 노드 종류와 config

### 실행 노드 (차례대로 실행되는 단계)

| type | 하는 일 | config |
|---|---|---|
| `agent` | AI 직원이 일함 | `agentId`(필수, 아래 목록), `prompt`(2000자, 구체적으로), `speedMode`: `standard`/`fast`, `disabled` |
| `human` | 앱 안에서 사람 승인 대기 | `prompt`(600자): 무엇을 확인할지 |
| `remote` | 스마트폰 리모트로 승인 또는 알림 | `prompt`, `mode`: `approve`/`notify`, `urgency`: `normal`/`urgent`, `timeoutMinutes`(0이면 무한), `timeoutPolicy`: `wait`/`approve`/`stop`, `channel`: `auto`/`cloud`/`lan` |
| `verify` | 결과 파일을 코드로 검사하는 gate | `requiredFiles`(배열), `jsonFiles`, `regexPatterns`, `minBytes`, `folderPath`, `onFail`: `escalate_human`/`stop`/`warn_continue` |
| `privacy` | 개인정보 가리기 또는 막기 | `rules`: `rrn`, `phone`, `email`, `card`, `bizno`, `account` 중 선택, `mode`: `mask`/`block_on_pii` |

에이전트 노드의 `model`, `machineId` 필드도 있지만 이 스킬에서는 `auto`로 둔다. 실제 모델과 기기는 아래의 공유 Model 노드와 Machine 노드로 정한다.

**agentId** (이 맥 기준. `check-workflow.mjs --env`로 최신 목록을 확인한다):
- `developer`: 장영실, 개발
- `marketer`: 보부상, 마케팅
- `writer`: 선비, 글쓰기
- `accountant`: 행랑 아씨, 세무
- `analyst`: 다모 수사관, 리서치와 역공학
- `motion`: 김홍도, 영상과 크리에이티브
- `desktop-ops`: 마당쇠, 데스크톱과 운영

### 시작과 끝

| type | config |
|---|---|
| `trigger` | `kind`: `manual` / `daily`(`time`: `"08:30"`) / `every`(`minutes`: 1~1440) / `watch`(`watchPath`: 폴더 변화 감시) |
| `output` | `{ "kind": "briefing" }`: 마지막에 결과를 브리핑으로 모음 |

### 붙이는 노드 (에이전트에 연결해서 쓰는 도구)

실행 순서에 들어가지 않는다. 선으로 연결된 에이전트가 이 도구를 쓴다.

| type | 하는 일 | config |
|---|---|---|
| `model` | 쓸 AI 모델 | `modelId`: `auto`/`claude`/`codex`/`gemini`/`agy`/`opencode`/`ollama`/`lmstudio`, `subModel`(예: `sonnet`, `qwen3:8b`), `effort`: `low`~`max` |
| `machine` | 실행할 컴퓨터 | `machineId`: `local`(OPCT가 켜진 이 맥) / `auto`(여유 있는 기기 자동 선택) / 연결된 기기 id(`check-workflow.mjs --env`의 "OPCT 연결 기기"). 가져올 때 지금 연결된 기기 id와 맞으면 그대로 쓰이고, 아니면 `auto`(라벨 "Auto · Best Mac")로 바뀐다. 연결 기기 목록이 없으면 다른 기기는 `auto` + 라벨에 기기 이름(예: "맥미니 M4 16GB")을 넣고, 가져온 뒤 사용자가 고르게 한다. |
| `eldo` | ELDO 브라우저 | `spaceMode`: `shared`/`dedicated`, `spaceName`(64자), `url`(시작 주소), `instructions`(600자: 프로필 지정 등) |
| `folder` | 폴더 읽기와 쓰기 | `path`(`~/...` 가능), `mode`: `read`/`write`/`read_write`, `pattern`(`*.md,*.png`), `maxFiles`, `includeSubdirs`, `filenameTemplate`(`{{date}}-{{agent}}.md`), `openOnFinish` |
| `comfyui` | 로컬 이미지 생성 | `workflowMode`: `auto`/`saved`/`custom`, `prompt`, `width`, `height`(512~1536), `steps` |
| `github` | 저장소 | `repo`(`owner/name`), `branch`, `localPath`, `action`: `sync`/`push` 등 |
| `business` | 내 사업 정보 | `websiteUrl`, `githubRepo`, `youtubeUrl`, `instagramUrl`, `localPath`, `notes` |
| `payment` | 결제 (테스트) | `provider`: `toss`/`paypal`/`both`, `mode`: `test`, `productName`, `price`, `currency` |
| `http` | GET 요청으로 데이터 받기 | `url`, `accept`: `auto`/`json`/`text`, `extractPath`, `maxChars` |
| `asset` | 지식, 파일, 메모 | `assetKind`: `rag`/`note`/`pdf`/`obsidian`/`akar`/…, `content`, `path` |
| `asset` (스킬) | 설치된 스킬을 에이전트에 붙임 | `assetKind`: `"skill"`, `assetId`: 스킬 id(= 스킬 폴더 이름, `--env` 목록), `path`: SKILL.md 경로(`~/...`), `content`: 에이전트에게 실제로 전달되는 글(아래) |

**Skill 노드가 실제로 하는 일:** OPCT는 실행할 때 연결된 에이전트 prompt에 `[@라벨] (skill): <content>` 한 줄을 넣을 뿐이다. content가 비면 path, 그것도 비면 assetId가 들어간다. 그러니 content에 이렇게 쓴다.
```
connect-ai-writer 스킬을 써. 먼저 ~/.claude/skills/connect-ai-writer/SKILL.md 를 읽고 그 순서를 따라. 이번에 쓸 부분: 네이버 블로그 초안 + AI 티 지우기.
```
경로를 같이 적는 이유: Claude CLI는 `~/.claude/skills`의 스킬을 스스로 알지만, codex, gemini, 로컬 모델은 모른다. 경로가 있으면 어느 모델이든 파일을 읽고 따를 수 있다.

**직원 기본 스킬:** OPCT 직원은 각자 기본 스킬을 이미 갖고 있다. 예: writer는 connect-ai-writer, marketer는 connect-ai-marketer, analyst는 reversebusiness. 정확한 목록은 `--env`의 "기본 스킬"에 나온다. 맞는 스킬을 가진 직원을 고르면 Skill 노드가 필요 없다.

**ELDO 프로필:** 전용 칸이 없다. `instructions`에 꼭 `ELDO 프로필 "이름"` 꼴로 적는다. 예: `"반드시 ELDO 프로필 \"업무계정\"로 스페이스를 열어. 다른 프로필은 쓰지 마."` 검사기는 이 꼴을 읽어서 프로필이 그 기기에 있는지 본다.
- 에이전트는 이 글을 보고 ELDO를 열 때 그 프로필을 고른다. OPCT가 강제하는 설정은 아니다.
- 프로필은 기기마다 따로다. 이 맥의 목록은 `~/.connect-ai/browser/profiles.json`(이름과 색만 있음)에 있고 `--env`에 나온다. 다른 기기의 목록은 OPCT가 보내주지 않는다.
- 없는 프로필 이름이면 ELDO는 Main으로 바꾸지 않고 `CAB_NO_PROFILE` 오류로 멈춘다.
- 적지 않으면 기본 프로필(Main)로 열린다. Main은 모든 ELDO에 있다(사용자가 이름을 바꾸지 않았다면).
- 프로필이 다른 일은 ELDO 노드를 프로필마다 따로 만든다. 한 노드에 프로필 두 개를 적지 않는다.
- **프로필이나 기기가 다른 ELDO 노드는 `spaceMode: "dedicated"`로 둔다.** OPCT Check의 자동 수정(`duplicate_sequential_eldo`)은 dedicated가 아닌 ELDO 노드가 2개 이상이면 하나로 합친다(parallel 노드가 없을 때). 합쳐지면 한 프로필로만 열린다. 검사기가 이 경우를 오류로 잡는다.

**ELDO 공유와 전용:** 순서대로 이어지는 단계들은 **ELDO 노드 1개(shared)**를 같이 연결한다. 같은 탭에서 이어 작업하기 때문이다. 동시에 도는 에이전트가 각자 다른 사이트를 봐야 하면 ELDO 노드 1개를 `dedicated`로 두고 여러 에이전트에 연결한다. 그러면 에이전트마다 별도 스페이스가 자동으로 생긴다.

## 3. 연결선 규칙

```json
{ "id": "e1", "from": "n_a", "to": "n_b" }
```

- **실행 흐름:** `trigger → agent → … → output`. 화살표 방향이 순서다.
- **병렬:** 한 노드에서 두 노드로 선을 나누면, 두 노드는 앞 단계가 끝난 뒤 **동시에** 실행된다. 두 노드가 같은 다음 노드로 모이면, 둘 다 끝나야 다음 노드가 시작된다. 별도의 parallel 노드는 필요 없다.
- **결과 전달:** 에이전트는 **바로 앞 실행 단계의 결과만** 자동으로 받는다. 그보다 앞 단계의 결과가 필요하면 prompt에 `@[그 노드 label]`을 적어야 같이 넘어온다. 예: 판단 단계 prompt에 "@[K-Startup 요약]과 @[기업마당 요약]을 비교해".
- **도구 연결:** `model/machine/eldo/folder(읽기) → agent`. 도구에서 에이전트 쪽으로 잇는다. 반대로 이어도 OPCT가 뒤집어 준다.
- **결과 저장:** `agent → folder(write)`. 이 방향이면 에이전트가 그 폴더에 쓴다. **OPCT는 에이전트의 최종 답변(마크다운)을 이 폴더에 `filenameTemplate` 이름으로 자동 저장한다.** 그러니 보고서 하나만 필요하면 prompt에 "최종 답변으로 출력하고 파일은 직접 만들지 마"라고 쓴다. 에이전트가 같은 이름으로 직접 저장하면 OPCT가 `-2`를 붙인 파일을 하나 더 만든다. 파일이 여러 개 필요할 때만 에이전트가 직접 쓰거나 `### FILE: <경로>` 블록을 쓰게 한다.
- **필수 조건:** OPCT Check는 모든 에이전트에 Model 노드와 Machine 노드가 연결돼 있어야 통과시킨다. 이 스킬의 규칙은 **같은 설정이면 노드는 하나만 만들고, 여러 에이전트에 선만 여러 개 잇는 것**이다.
- 서로 이어지지 않은 그룹이 여러 개면 `multi_chain` 경고가 뜬다. 한 워크플로우는 한 흐름으로 만든다.

## 4. 최소 예시 (리서치 → 글·숏츠 동시 → 사람 확인 → 브리핑)

```json
{
  "format": "opct-workflow-v1",
  "name": "트렌드 콘텐츠",
  "desc": "리서치 후 블로그와 숏츠 대본을 동시에 만들고 확인받기",
  "mode": "dag",
  "workflow": {
    "nodes": [
      { "id": "n_start", "type": "trigger", "label": "매일 07:30", "config": { "kind": "daily", "time": "07:30" } },
      { "id": "n_research", "type": "agent", "label": "트렌드 조사", "config": { "agentId": "analyst", "prompt": "..." } },
      { "id": "n_blog", "type": "agent", "label": "블로그 초안", "config": { "agentId": "writer", "prompt": "..." } },
      { "id": "n_shorts", "type": "agent", "label": "숏츠 대본", "config": { "agentId": "motion", "prompt": "..." } },
      { "id": "n_human", "type": "human", "label": "확인", "config": { "prompt": "블로그와 대본을 확인해 주세요." } },
      { "id": "n_out", "type": "output", "label": "Briefing", "config": { "kind": "briefing" } },
      { "id": "n_model", "type": "model", "label": "Claude", "config": { "modelId": "claude" } },
      { "id": "n_mac", "type": "machine", "label": "Auto Machine", "config": { "machineId": "auto" } }
    ],
    "edges": [
      { "id": "e1", "from": "n_start", "to": "n_research" },
      { "id": "e2", "from": "n_research", "to": "n_blog" },
      { "id": "e3", "from": "n_research", "to": "n_shorts" },
      { "id": "e4", "from": "n_blog", "to": "n_human" },
      { "id": "e5", "from": "n_shorts", "to": "n_human" },
      { "id": "e6", "from": "n_human", "to": "n_out" },
      { "id": "m1", "from": "n_model", "to": "n_research" },
      { "id": "m2", "from": "n_model", "to": "n_blog" },
      { "id": "m3", "from": "n_model", "to": "n_shorts" },
      { "id": "h1", "from": "n_mac", "to": "n_research" },
      { "id": "h2", "from": "n_mac", "to": "n_blog" },
      { "id": "h3", "from": "n_mac", "to": "n_shorts" }
    ]
  }
}
```
