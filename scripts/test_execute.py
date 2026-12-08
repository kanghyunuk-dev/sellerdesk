"""
execute.py 리팩터링 안전망 테스트.
리팩터링 전후 동작이 동일한지 검증한다.
"""

import json
import os
import subprocess
import sys
import textwrap
from datetime import datetime, timezone, timedelta
from pathlib import Path
from unittest.mock import patch, MagicMock

import pytest

sys.path.insert(0, str(Path(__file__).parent))
import execute as ex


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture
def tmp_project(tmp_path):
    """phases/, AGENTS.md, docs/ 를 갖춘 임시 프로젝트 구조."""
    phases_dir = tmp_path / "phases"
    phases_dir.mkdir()

    agents_md = tmp_path / "AGENTS.md"
    agents_md.write_text("# Rules\n- rule one\n- rule two")

    docs_dir = tmp_path / "docs"
    docs_dir.mkdir()
    (docs_dir / "arch.md").write_text("# Architecture\nSome content")
    (docs_dir / "guide.md").write_text("# Guide\nAnother doc")

    return tmp_path


@pytest.fixture
def phase_dir(tmp_project):
    """step 3개를 가진 phase 디렉토리."""
    d = tmp_project / "phases" / "0-mvp"
    d.mkdir()

    index = {
        "project": "TestProject",
        "phase": "mvp",
        "steps": [
            {"step": 0, "name": "setup", "status": "completed", "summary": "프로젝트 초기화 완료"},
            {"step": 1, "name": "core", "status": "completed", "summary": "핵심 로직 구현"},
            {"step": 2, "name": "ui", "status": "pending"},
        ],
    }
    (d / "index.json").write_text(json.dumps(index, indent=2, ensure_ascii=False))
    (d / "step2.md").write_text("# Step 2: UI\n\nUI를 구현하세요.")

    return d


@pytest.fixture
def top_index(tmp_project):
    """phases/index.json (top-level)."""
    top = {
        "phases": [
            {"dir": "0-mvp", "status": "pending"},
            {"dir": "1-polish", "status": "pending"},
        ]
    }
    p = tmp_project / "phases" / "index.json"
    p.write_text(json.dumps(top, indent=2))
    return p


@pytest.fixture
def executor(tmp_project, phase_dir):
    """테스트용 StepExecutor 인스턴스. git 호출은 별도 mock 필요."""
    with patch.object(ex, "ROOT", tmp_project):
        inst = ex.StepExecutor("0-mvp")
    # 내부 경로를 tmp_project 기준으로 재설정
    inst._root = str(tmp_project)
    inst._phases_dir = tmp_project / "phases"
    inst._phase_dir = phase_dir
    inst._phase_dir_name = "0-mvp"
    inst._index_file = phase_dir / "index.json"
    inst._top_index_file = tmp_project / "phases" / "index.json"
    return inst


# ---------------------------------------------------------------------------
# _stamp (= 이전 now_iso)
# ---------------------------------------------------------------------------

class TestStamp:
    def test_returns_kst_timestamp(self, executor):
        result = executor._stamp()
        assert "+0900" in result

    def test_format_is_iso(self, executor):
        result = executor._stamp()
        dt = datetime.strptime(result, "%Y-%m-%dT%H:%M:%S%z")
        assert dt.tzinfo is not None

    def test_is_current_time(self, executor):
        before = datetime.now(ex.StepExecutor.TZ).replace(microsecond=0)
        result = executor._stamp()
        after = datetime.now(ex.StepExecutor.TZ).replace(microsecond=0) + timedelta(seconds=1)
        parsed = datetime.strptime(result, "%Y-%m-%dT%H:%M:%S%z")
        assert before <= parsed <= after


# ---------------------------------------------------------------------------
# _read_json / _write_json
# ---------------------------------------------------------------------------

class TestJsonHelpers:
    def test_roundtrip(self, tmp_path):
        data = {"key": "값", "nested": [1, 2, 3]}
        p = tmp_path / "test.json"
        ex.StepExecutor._write_json(p, data)
        loaded = ex.StepExecutor._read_json(p)
        assert loaded == data

    def test_save_ensures_ascii_false(self, tmp_path):
        p = tmp_path / "test.json"
        ex.StepExecutor._write_json(p, {"한글": "테스트"})
        raw = p.read_text()
        assert "한글" in raw
        assert "\\u" not in raw

    def test_save_indented(self, tmp_path):
        p = tmp_path / "test.json"
        ex.StepExecutor._write_json(p, {"a": 1})
        raw = p.read_text()
        assert "\n" in raw

    def test_load_nonexistent_raises(self, tmp_path):
        with pytest.raises(FileNotFoundError):
            ex.StepExecutor._read_json(tmp_path / "nope.json")


# ---------------------------------------------------------------------------
# _load_guardrails
# ---------------------------------------------------------------------------

class TestLoadGuardrails:
    def test_loads_agents_md_and_docs(self, executor, tmp_project):
        with patch.object(ex, "ROOT", tmp_project):
            result = executor._load_guardrails()
        assert "## 프로젝트 규칙 (AGENTS.md)" in result
        assert "# Rules" in result
        assert "rule one" in result
        assert "# Architecture" in result
        assert "# Guide" in result

    def test_does_not_read_claude_md(self, executor, tmp_project):
        # Codex는 AGENTS.md를 읽는다. CLAUDE.md는 가드레일에 넣지 않는다
        (tmp_project / "CLAUDE.md").write_text("CLAUDE_ONLY_RULE")
        with patch.object(ex, "ROOT", tmp_project):
            result = executor._load_guardrails()
        assert "CLAUDE_ONLY_RULE" not in result
        assert "CLAUDE.md" not in result

    def test_sections_separated_by_divider(self, executor, tmp_project):
        with patch.object(ex, "ROOT", tmp_project):
            result = executor._load_guardrails()
        assert "---" in result

    def test_docs_sorted_alphabetically(self, executor, tmp_project):
        with patch.object(ex, "ROOT", tmp_project):
            result = executor._load_guardrails()
        arch_pos = result.index("arch")
        guide_pos = result.index("guide")
        assert arch_pos < guide_pos

    def test_no_agents_md(self, executor, tmp_project):
        (tmp_project / "AGENTS.md").unlink()
        with patch.object(ex, "ROOT", tmp_project):
            result = executor._load_guardrails()
        assert "AGENTS.md" not in result
        assert "Architecture" in result

    def test_no_docs_dir(self, executor, tmp_project):
        import shutil
        shutil.rmtree(tmp_project / "docs")
        with patch.object(ex, "ROOT", tmp_project):
            result = executor._load_guardrails()
        assert "Rules" in result
        assert "Architecture" not in result

    def test_empty_project(self, tmp_path):
        with patch.object(ex, "ROOT", tmp_path):
            # executor가 필요 없는 static-like 동작이므로 임시 인스턴스
            phases_dir = tmp_path / "phases" / "dummy"
            phases_dir.mkdir(parents=True)
            idx = {"project": "T", "phase": "t", "steps": []}
            (phases_dir / "index.json").write_text(json.dumps(idx))
            inst = ex.StepExecutor.__new__(ex.StepExecutor)
            result = inst._load_guardrails()
        assert result == ""


# ---------------------------------------------------------------------------
# _build_step_context
# ---------------------------------------------------------------------------

class TestBuildStepContext:
    def test_includes_completed_with_summary(self, phase_dir):
        index = json.loads((phase_dir / "index.json").read_text())
        result = ex.StepExecutor._build_step_context(index)
        assert "Step 0 (setup): 프로젝트 초기화 완료" in result
        assert "Step 1 (core): 핵심 로직 구현" in result

    def test_excludes_pending(self, phase_dir):
        index = json.loads((phase_dir / "index.json").read_text())
        result = ex.StepExecutor._build_step_context(index)
        assert "ui" not in result

    def test_excludes_completed_without_summary(self, phase_dir):
        index = json.loads((phase_dir / "index.json").read_text())
        del index["steps"][0]["summary"]
        result = ex.StepExecutor._build_step_context(index)
        assert "setup" not in result
        assert "core" in result

    def test_empty_when_no_completed(self):
        index = {"steps": [{"step": 0, "name": "a", "status": "pending"}]}
        result = ex.StepExecutor._build_step_context(index)
        assert result == ""

    def test_has_header(self, phase_dir):
        index = json.loads((phase_dir / "index.json").read_text())
        result = ex.StepExecutor._build_step_context(index)
        assert result.startswith("## 이전 Step 산출물")


# ---------------------------------------------------------------------------
# _build_preamble
# ---------------------------------------------------------------------------

class TestBuildPreamble:
    def test_includes_project_name(self, executor):
        result = executor._build_preamble("", "")
        assert "TestProject" in result

    def test_includes_guardrails(self, executor):
        result = executor._build_preamble("GUARD_CONTENT", "")
        assert "GUARD_CONTENT" in result

    def test_includes_step_context(self, executor):
        ctx = "## 이전 Step 산출물\n\n- Step 0: done"
        result = executor._build_preamble("", ctx)
        assert "이전 Step 산출물" in result

    def test_includes_commit_example(self, executor):
        result = executor._build_preamble("", "")
        # 커밋 메시지 예시는 한국어 형식이어야 한다
        assert "feat(mvp): N단계 — <step-name>" in result

    def test_includes_rules(self, executor):
        result = executor._build_preamble("", "")
        assert "작업 규칙" in result
        assert "AC" in result

    def test_no_retry_section_by_default(self, executor):
        result = executor._build_preamble("", "")
        assert "이전 시도 실패" not in result

    def test_retry_section_with_prev_error(self, executor):
        result = executor._build_preamble("", "", prev_error="타입 에러 발생")
        assert "이전 시도 실패" in result
        assert "타입 에러 발생" in result

    def test_includes_max_retries(self, executor):
        result = executor._build_preamble("", "")
        assert str(ex.StepExecutor.MAX_RETRIES) in result

    def test_includes_index_path(self, executor):
        result = executor._build_preamble("", "")
        assert "/phases/0-mvp/index.json" in result


# ---------------------------------------------------------------------------
# _update_top_index
# ---------------------------------------------------------------------------

class TestUpdateTopIndex:
    def test_completed(self, executor, top_index):
        executor._top_index_file = top_index
        executor._update_top_index("completed")
        data = json.loads(top_index.read_text())
        mvp = next(p for p in data["phases"] if p["dir"] == "0-mvp")
        assert mvp["status"] == "completed"
        assert "completed_at" in mvp

    def test_error(self, executor, top_index):
        executor._top_index_file = top_index
        executor._update_top_index("error")
        data = json.loads(top_index.read_text())
        mvp = next(p for p in data["phases"] if p["dir"] == "0-mvp")
        assert mvp["status"] == "error"
        assert "failed_at" in mvp

    def test_blocked(self, executor, top_index):
        executor._top_index_file = top_index
        executor._update_top_index("blocked")
        data = json.loads(top_index.read_text())
        mvp = next(p for p in data["phases"] if p["dir"] == "0-mvp")
        assert mvp["status"] == "blocked"
        assert "blocked_at" in mvp

    def test_other_phases_unchanged(self, executor, top_index):
        executor._top_index_file = top_index
        executor._update_top_index("completed")
        data = json.loads(top_index.read_text())
        polish = next(p for p in data["phases"] if p["dir"] == "1-polish")
        assert polish["status"] == "pending"

    def test_nonexistent_dir_is_noop(self, executor, top_index):
        executor._top_index_file = top_index
        executor._phase_dir_name = "no-such-dir"
        original = json.loads(top_index.read_text())
        executor._update_top_index("completed")
        after = json.loads(top_index.read_text())
        for p_before, p_after in zip(original["phases"], after["phases"]):
            assert p_before["status"] == p_after["status"]

    def test_no_top_index_file(self, executor, tmp_path):
        executor._top_index_file = tmp_path / "nonexistent.json"
        executor._update_top_index("completed")  # should not raise


# ---------------------------------------------------------------------------
# _checkout_branch (mocked)
# ---------------------------------------------------------------------------

class TestCheckoutBranch:
    def _mock_git(self, executor, responses):
        call_idx = {"i": 0}
        def fake_git(*args):
            idx = call_idx["i"]
            call_idx["i"] += 1
            if idx < len(responses):
                return responses[idx]
            return MagicMock(returncode=0, stdout="", stderr="")
        executor._run_git = fake_git

    def test_already_on_branch(self, executor):
        self._mock_git(executor, [
            MagicMock(returncode=0, stdout="feat-mvp\n", stderr=""),
        ])
        executor._checkout_branch()  # should return without checkout

    def test_branch_exists_checkout(self, executor):
        self._mock_git(executor, [
            MagicMock(returncode=0, stdout="main\n", stderr=""),
            MagicMock(returncode=0, stdout="", stderr=""),
            MagicMock(returncode=0, stdout="", stderr=""),
        ])
        executor._checkout_branch()

    def test_branch_not_exists_create(self, executor):
        self._mock_git(executor, [
            MagicMock(returncode=0, stdout="main\n", stderr=""),
            MagicMock(returncode=1, stdout="", stderr="not found"),
            MagicMock(returncode=0, stdout="", stderr=""),
        ])
        executor._checkout_branch()

    def test_checkout_fails_exits(self, executor):
        self._mock_git(executor, [
            MagicMock(returncode=0, stdout="main\n", stderr=""),
            MagicMock(returncode=1, stdout="", stderr=""),
            MagicMock(returncode=1, stdout="", stderr="dirty tree"),
        ])
        with pytest.raises(SystemExit) as exc_info:
            executor._checkout_branch()
        assert exc_info.value.code == 1

    def test_no_git_exits(self, executor):
        self._mock_git(executor, [
            MagicMock(returncode=1, stdout="", stderr="not a git repo"),
        ])
        with pytest.raises(SystemExit) as exc_info:
            executor._checkout_branch()
        assert exc_info.value.code == 1


# ---------------------------------------------------------------------------
# _commit_step (mocked)
# ---------------------------------------------------------------------------

class TestCommitStep:
    def test_two_phase_commit(self, executor):
        calls = []
        def fake_git(*args):
            calls.append(args)
            if args[:2] == ("diff", "--cached"):
                return MagicMock(returncode=1)
            return MagicMock(returncode=0, stdout="", stderr="")
        executor._run_git = fake_git

        executor._commit_step(2, "ui")

        commit_calls = [c for c in calls if c[0] == "commit"]
        assert len(commit_calls) == 2
        # 커밋 메시지는 한국어로 남긴다
        assert commit_calls[0][2] == "feat(mvp): 2단계 — ui"
        assert commit_calls[1][2] == "chore(mvp): 2단계 실행 결과 기록"

    def test_no_code_changes_skips_feat_commit(self, executor):
        call_count = {"diff": 0}
        calls = []
        def fake_git(*args):
            calls.append(args)
            if args[:2] == ("diff", "--cached"):
                call_count["diff"] += 1
                if call_count["diff"] == 1:
                    return MagicMock(returncode=0)
                return MagicMock(returncode=1)
            return MagicMock(returncode=0, stdout="", stderr="")
        executor._run_git = fake_git

        executor._commit_step(2, "ui")

        commit_msgs = [c[2] for c in calls if c[0] == "commit"]
        assert len(commit_msgs) == 1
        assert "chore" in commit_msgs[0]


# ---------------------------------------------------------------------------
# _finalize
# ---------------------------------------------------------------------------

class TestFinalize:
    def test_phase_completed_commit_message_is_korean(self, executor, top_index):
        executor._top_index_file = top_index
        calls = []
        def fake_git(*args):
            calls.append(args)
            if args[:2] == ("diff", "--cached"):
                return MagicMock(returncode=1)
            return MagicMock(returncode=0, stdout="", stderr="")
        executor._run_git = fake_git

        executor._finalize()

        commit_msgs = [c[2] for c in calls if c[0] == "commit"]
        assert commit_msgs == ["chore(mvp): 페이즈 완료 처리"]


# ---------------------------------------------------------------------------
# _invoke_codex (mocked)
# ---------------------------------------------------------------------------

def _fake_popen(stdout="", stderr="", returncode=0):
    """subprocess.Popen이 돌려주는 프로세스 객체 흉내. communicate()가 (stdout, stderr)를 돌려준다."""
    proc = MagicMock(pid=4321, returncode=returncode)
    proc.communicate.return_value = (stdout, stderr)
    return proc


class TestInvokeCodex:
    def test_invokes_codex_exec_with_correct_args(self, executor):
        proc = _fake_popen(stdout='{"type": "turn.completed"}\n')
        step = {"step": 2, "name": "ui"}
        preamble = "PREAMBLE\n"

        with patch("subprocess.Popen", return_value=proc) as mock_popen:
            executor._invoke_codex(step, preamble)

        cmd = mock_popen.call_args[0][0]
        assert cmd[:2] == ["codex", "exec"]
        # 승인 프롬프트 없이 실행한다 (claude의 --dangerously-skip-permissions에 해당)
        assert "--dangerously-bypass-approvals-and-sandbox" in cmd
        # 실행 이벤트를 JSONL로 받아 stepN-output.json에 남긴다
        assert "--json" in cmd
        assert not any("claude" in arg for arg in cmd)

    def test_runs_project_hooks_without_manual_trust(self, executor):
        proc = _fake_popen()
        step = {"step": 2, "name": "ui"}

        with patch("subprocess.Popen", return_value=proc) as mock_popen:
            executor._invoke_codex(step, "preamble")

        cmd = mock_popen.call_args[0][0]
        # 신뢰(/hooks)하지 않은 훅은 조용히 건너뛰므로, 자동 실행에서도
        # .codex/hooks.json의 TDD 가드·위험 명령 차단·Stop 검사가 돌게 한다
        assert "--dangerously-bypass-hook-trust" in cmd

    def test_prompt_is_passed_via_stdin(self, executor):
        proc = _fake_popen()
        step = {"step": 2, "name": "ui"}

        with patch("subprocess.Popen", return_value=proc) as mock_popen:
            executor._invoke_codex(step, "PREAMBLE\n")

        cmd = mock_popen.call_args[0][0]
        # 프롬프트 자리에 "-"를 주면 codex exec가 stdin에서 프롬프트를 읽는다
        assert cmd[-1] == "-"
        assert mock_popen.call_args[1]["stdin"] == subprocess.PIPE
        # 프롬프트는 명령줄이 아니라 stdin(communicate의 input)으로 전달되어야 한다
        prompt = proc.communicate.call_args_list[0][1]["input"]
        assert "PREAMBLE" in prompt
        assert "UI를 구현하세요" in prompt
        assert not any("PREAMBLE" in arg for arg in cmd)

    def test_saves_output_json(self, executor):
        proc = _fake_popen(stdout='{"ok": true}')
        step = {"step": 2, "name": "ui"}

        with patch("subprocess.Popen", return_value=proc):
            executor._invoke_codex(step, "preamble")

        output_file = executor._phase_dir / "step2-output.json"
        assert output_file.exists()
        data = json.loads(output_file.read_text())
        assert data["step"] == 2
        assert data["name"] == "ui"
        assert data["exitCode"] == 0
        assert data["timedOut"] is False

    def test_nonexistent_step_file_exits(self, executor):
        step = {"step": 99, "name": "nonexistent"}
        with pytest.raises(SystemExit) as exc_info:
            executor._invoke_codex(step, "preamble")
        assert exc_info.value.code == 1

    def test_timeout_is_1800(self, executor):
        proc = _fake_popen(stdout="{}")
        step = {"step": 2, "name": "ui"}

        with patch("subprocess.Popen", return_value=proc):
            executor._invoke_codex(step, "preamble")

        assert proc.communicate.call_args_list[0][1]["timeout"] == 1800

    def test_timeout_kills_process_tree_and_keeps_output(self, executor):
        proc = _fake_popen(returncode=1)
        proc.communicate.side_effect = [
            subprocess.TimeoutExpired("codex", 1800),
            ("partial-events", "partial-err"),
        ]
        step = {"step": 2, "name": "ui"}

        with patch("subprocess.Popen", return_value=proc), \
                patch.object(ex, "kill_process_tree") as kill:
            output = executor._invoke_codex(step, "preamble")

        # 시간이 넘으면 Codex와 그 자식 프로세스를 모두 끈다
        kill.assert_called_once_with(proc)
        # 끈 뒤에 남은 출력을 읽는다 (입력은 이미 보냈으므로 다시 보내지 않는다)
        assert proc.communicate.call_args_list[1] == ((), {})
        assert output["timedOut"] is True
        assert output["stdout"] == "partial-events"
        data = json.loads((executor._phase_dir / "step2-output.json").read_text())
        assert data["timedOut"] is True

    def test_posix_starts_codex_in_new_session(self, executor):
        proc = _fake_popen()
        step = {"step": 2, "name": "ui"}

        with patch.object(ex, "IS_WINDOWS", False), \
                patch("subprocess.Popen", return_value=proc) as mock_popen:
            executor._invoke_codex(step, "preamble")

        # 새 프로세스 그룹으로 띄워야 시간 초과 때 자식까지 한 번에 끌 수 있다
        assert mock_popen.call_args[1]["start_new_session"] is True

    def test_windows_does_not_use_new_session(self, executor):
        proc = _fake_popen()
        step = {"step": 2, "name": "ui"}

        with patch.object(ex, "IS_WINDOWS", True), \
                patch("subprocess.Popen", return_value=proc) as mock_popen:
            executor._invoke_codex(step, "preamble")

        assert mock_popen.call_args[1]["start_new_session"] is False


# ---------------------------------------------------------------------------
# kill_process_tree
# ---------------------------------------------------------------------------

class TestKillProcessTree:
    def test_windows_kills_tree_with_taskkill(self):
        proc = MagicMock(pid=4321)
        with patch.object(ex, "IS_WINDOWS", True), \
                patch("subprocess.run") as mock_run:
            ex.kill_process_tree(proc)

        # 부모만 끄면 Windows에서는 자식 codex가 남아 계속 작업한다 → /T로 자식까지 끈다
        assert mock_run.call_args[0][0] == ["taskkill", "/F", "/T", "/PID", "4321"]

    def test_posix_kills_process_group(self):
        proc = MagicMock(pid=4321)
        with patch.object(ex, "IS_WINDOWS", False), \
                patch.object(ex.os, "killpg", create=True) as killpg:
            ex.kill_process_tree(proc)

        assert killpg.call_args[0][0] == 4321

    def test_posix_already_exited_is_ignored(self):
        proc = MagicMock(pid=4321)
        proc.kill.side_effect = ProcessLookupError
        with patch.object(ex, "IS_WINDOWS", False), \
                patch.object(ex.os, "killpg", create=True, side_effect=ProcessLookupError):
            ex.kill_process_tree(proc)  # 예외 없이 끝난다


# ---------------------------------------------------------------------------
# _execute_single_step: 재시도와 시간 초과
# ---------------------------------------------------------------------------

class TestExecuteSingleStep:
    STEP = {"step": 2, "name": "ui", "status": "pending"}

    def _setup(self, executor, top_index, *, timed_out, status_after="pending"):
        """_invoke_codex를 흉내 낸다. status_after가 pending이 아니면 Codex가 index.json을 고친 것처럼 만든다."""
        executor._top_index_file = top_index
        executor._commit_step = MagicMock()
        calls = []

        def fake_invoke(step, preamble):
            calls.append(preamble)
            if status_after != "pending":
                idx = json.loads(executor._index_file.read_text(encoding="utf-8"))
                for s in idx["steps"]:
                    if s["step"] == 2:
                        s["status"] = status_after
                        s["summary"] = "UI 완료"
                executor._index_file.write_text(json.dumps(idx, ensure_ascii=False), encoding="utf-8")
            return {"step": 2, "name": "ui", "exitCode": 1 if timed_out else 0,
                    "timedOut": timed_out, "stdout": "", "stderr": ""}

        executor._invoke_codex = fake_invoke
        return calls

    def _step2(self, executor):
        idx = json.loads(executor._index_file.read_text(encoding="utf-8"))
        return next(s for s in idx["steps"] if s["step"] == 2)

    def test_failure_retries_at_most_max_retries(self, executor, top_index):
        calls = self._setup(executor, top_index, timed_out=False)

        with pytest.raises(SystemExit) as exc_info:
            executor._execute_single_step(dict(self.STEP), "")

        # 일반 실패는 MAX_RETRIES(3)회까지만 시도하고 error로 멈춘다 (무한 반복하지 않는다)
        assert exc_info.value.code == 1
        assert len(calls) == ex.StepExecutor.MAX_RETRIES
        s = self._step2(executor)
        assert s["status"] == "error"
        assert s["error_message"].startswith("[3회 시도 후 실패]")

    def test_timeout_stops_without_retry(self, executor, top_index):
        calls = self._setup(executor, top_index, timed_out=True)

        with pytest.raises(SystemExit) as exc_info:
            executor._execute_single_step(dict(self.STEP), "")

        # 시간 초과는 같은 프롬프트로 다시 돌려도 또 넘기 쉬워 재시도하지 않는다
        assert exc_info.value.code == 1
        assert len(calls) == 1
        s = self._step2(executor)
        assert s["status"] == "error"
        assert "30분 초과" in s["error_message"]
        assert "재시도 안 함" in s["error_message"]
        assert "failed_at" in s
        executor._commit_step.assert_called_once_with(2, "ui")
        top = json.loads(top_index.read_text())
        assert top["phases"][0]["status"] == "error"

    def test_timeout_after_step_completed_counts_as_completed(self, executor, top_index):
        self._setup(executor, top_index, timed_out=True, status_after="completed")

        # Codex가 AC를 통과시키고 completed를 기록한 뒤 끝나지 못한 경우는 완료로 본다
        assert executor._execute_single_step(dict(self.STEP), "") is True
        assert self._step2(executor)["status"] == "completed"


# ---------------------------------------------------------------------------
# progress_indicator (= 이전 Spinner)
# ---------------------------------------------------------------------------

class TestProgressIndicator:
    def test_context_manager(self):
        import time
        with ex.progress_indicator("test") as pi:
            time.sleep(0.15)
        assert pi.elapsed >= 0.1

    def test_elapsed_increases(self):
        import time
        with ex.progress_indicator("test") as pi:
            time.sleep(0.2)
        assert pi.elapsed > 0


# ---------------------------------------------------------------------------
# main() CLI 파싱 (mocked)
# ---------------------------------------------------------------------------

class TestMainCli:
    def test_no_args_exits(self):
        with patch("sys.argv", ["execute.py"]):
            with pytest.raises(SystemExit) as exc_info:
                ex.main()
            assert exc_info.value.code == 2  # argparse exits with 2

    def test_invalid_phase_dir_exits(self):
        with patch("sys.argv", ["execute.py", "nonexistent"]):
            with patch.object(ex, "ROOT", Path("/tmp/fake_nonexistent")):
                with pytest.raises(SystemExit) as exc_info:
                    ex.main()
                assert exc_info.value.code == 1

    def test_missing_index_exits(self, tmp_project):
        (tmp_project / "phases" / "empty").mkdir()
        with patch("sys.argv", ["execute.py", "empty"]):
            with patch.object(ex, "ROOT", tmp_project):
                with pytest.raises(SystemExit) as exc_info:
                    ex.main()
                assert exc_info.value.code == 1


# ---------------------------------------------------------------------------
# _check_blockers (= 이전 main() error/blocked 체크)
# ---------------------------------------------------------------------------

class TestCheckBlockers:
    def _make_executor_with_steps(self, tmp_project, steps):
        d = tmp_project / "phases" / "test-phase"
        d.mkdir(exist_ok=True)
        index = {"project": "T", "phase": "test", "steps": steps}
        (d / "index.json").write_text(json.dumps(index))

        with patch.object(ex, "ROOT", tmp_project):
            inst = ex.StepExecutor.__new__(ex.StepExecutor)
        inst._root = str(tmp_project)
        inst._phases_dir = tmp_project / "phases"
        inst._phase_dir = d
        inst._phase_dir_name = "test-phase"
        inst._index_file = d / "index.json"
        inst._top_index_file = tmp_project / "phases" / "index.json"
        inst._phase_name = "test"
        inst._total = len(steps)
        return inst

    def test_error_step_exits_1(self, tmp_project):
        steps = [
            {"step": 0, "name": "ok", "status": "completed"},
            {"step": 1, "name": "bad", "status": "error", "error_message": "fail"},
        ]
        inst = self._make_executor_with_steps(tmp_project, steps)
        with pytest.raises(SystemExit) as exc_info:
            inst._check_blockers()
        assert exc_info.value.code == 1

    def test_blocked_step_exits_2(self, tmp_project):
        steps = [
            {"step": 0, "name": "ok", "status": "completed"},
            {"step": 1, "name": "stuck", "status": "blocked", "blocked_reason": "API key"},
        ]
        inst = self._make_executor_with_steps(tmp_project, steps)
        with pytest.raises(SystemExit) as exc_info:
            inst._check_blockers()
        assert exc_info.value.code == 2
