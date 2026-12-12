@AGENTS.md

## Claude Code

- Claude Code는 문서, `/harness` step 설계, 리뷰, PR, develop 머지를 맡는다. 앱 구현 코드(`src/` 등)는 직접 쓰지 않는다. 구현은 Codex가 `scripts/execute.py`로 한다
- `/harness`로 phase 파일을 만든 뒤의 실행·리뷰·PR·머지는 `.claude/commands/harness.md`의 E~H를 따른다
- develop으로 가는 PR만 머지한다. main으로 가는 릴리스 PR은 사용자가 머지한다
