# opct-workflow-builder

[OPCT](https://opct.ai)(CONNECT AI LAB의 AI 직원 앱)에서 바로 가져와 쓸 수 있는 **워크플로우 JSON**을 만들어 주는 Claude Code 스킬이에요.

"매일 아침 메일 정리해서 보고해 줘"처럼 말로 요청하면 이렇게 해요.

1. 필요한 걸 물어봐요. 언제 시작할지, 결과를 어디에 둘지, 어느 기기에서 돌릴지, 어떤 ELDO 프로필을 쓸지 같은 것들이에요.
2. 기기 스펙에 맞춰 직렬·병렬을 설계해요. 노드는 필요한 만큼만 써요.
3. OPCT 앱 안의 검사 코드로 JSON을 검사해요.
4. 설계 과정을 모르는 새 검사자가 **블라인드 검사**를 해요.

> CONNECT AI LAB의 공식 도구가 아니에요. OPCT 앱 코드는 포함하지 않고, 설치된 OPCT 앱의 검사 코드를 불러서 써요.

## 주요 기능

- **의도 파악:** 애매하면 만들기 전에 질문을 모아서 한 번에 물어요.
- **공유 노드:** Model·Machine 노드는 설정마다 하나만 만들고 여러 에이전트에 연결해요.
- **연결 기기 활용:**
  - OPCT에 연결된 기기(맥미니, 윈도우 PC 등)의 칩, 메모리, CLI, 로컬 모델, 동시 실행 한도를 읽어요.
  - 어떤 기기를 쓸지 물어봐요.
  - 무거운 일은 센 기기로 보내고, 동시 한도를 넘지 않게 나눠요.
- **ELDO 프로필:**
  - 이 맥의 ELDO 프로필을 읽어서 어떤 계정으로 할지 물어봐요.
  - 없는 프로필이나 OPCT가 합쳐 버릴 위험이 있는 노드는 검사에서 잡아요.
- **스킬 연결:** 설치된 Claude 스킬 중 맞는 것만 골라 붙여요. 직원 기본 스킬과 겹치는 건 넣지 않아요.
- **안전:**
  - 발행·전송·결제·삭제 앞에는 사람 확인을 둬요.
  - 로그인은 사람에게 넘겨요.
  - OPCT의 대표 전용 API는 우회하지 않아요.

## 필요한 것

- macOS에 설치된 [OPCT](https://opct.ai) 앱 (`/Applications/OPCT.app`)
- [Claude Code](https://claude.com/claude-code)
- Node.js 18 이상

## 설치

```bash
git clone https://github.com/kimsihyun1231/opct-workflow-builder.git ~/.claude/skills/opct-workflow-builder
```

Claude Code를 다시 열고 "OPCT 워크플로우 만들어 줘"라고 하면 스킬이 켜져요.

## 쓰는 법

### 1. (선택) 연결된 기기 목록 저장

OPCT의 기기 목록은 대표 전용이라 스킬이 직접 읽지 않아요. 아래 명령을 **직접** 한 번 실행해 주세요. 기기 정보만 저장되고, 보안 토큰과 합류 명령은 저장되지 않아요.

```bash
/Applications/OPCT.app/Contents/Resources/node/bin/node /Applications/OPCT.app/Contents/Resources/app/bin/connect-ai-hq.mjs nodes --json | node ~/.claude/skills/opct-workflow-builder/scripts/check-workflow.mjs --save-nodes
```

기기를 새로 연결하거나 빼면 다시 실행하세요.

### 2. 워크플로우 요청

Claude Code에 하고 싶은 일을 말하면 돼요. 예시예요.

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
evals/                        스킬 시험 사례
```

## 라이선스

[MIT](LICENSE)
