---
tags: [skill-creator]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

지원사업 사이트 5곳(K-Startup, 기업마당, IRIS, 중진공, 서울시) ELDO로 조사해서 요약 표 만들고 우리 아이템(AI 학습앱)에 맞는 거 골라 주는 OPCT 워크플로우 짜 줘. 기기는 맥북 M2 Pro 32GB랑 맥미니 M4 16GB 두 대고, 사이트 요약은 맥미니에서 ollama qwen3:8b로, 최종 적합성 판단은 맥북에서 claude로 해. 수동 실행이고 결과는 ~/Documents/OPCT/지원사업 폴더에. ELDO는 test 프로필로.
