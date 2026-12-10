"""Tests for the approval modal the chat view opens from a permission.requested event."""

from __future__ import annotations

import asyncio
import threading
from collections.abc import Iterator

import pytest

from hachi.client.sse import RuntimeEvent
from hachi.tui.cockpit.app import CockpitApp
from hachi.tui.cockpit.approval import ApprovalModal
from hachi.tui.cockpit.data import CockpitData
from hachi.tui.cockpit.help import HelpModal
from hachi.tui.cockpit.screen import CockpitScreen
from hachi.tui.cockpit.views.chat import ChatView

_PERMISSION_EVENT = RuntimeEvent(
    sequence=1,
    event_type="permission.requested",
    payload={
        "request_id": "req-1",
        "operation": "write",
        "tool": "write_file",
        "target": "notes.txt",
        "reason": "save the summary",
        "policy_summary": "asks first",
    },
    time="2026-12-09T10:00:00Z",
)


def test_an_approval_that_arrives_under_another_overlay_can_still_be_decided(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """BB-186: the modal acts through the chat view's cockpit screen, not the top screen."""
    decisions: list[tuple[str, str]] = []
    toasts: list[str] = []
    monkeypatch.setattr(
        CockpitData,
        "decide_approval",
        lambda _self, request_id, action, rationale="": (
            decisions.append((request_id, action)) or {"resolved": True}
        ),
    )
    monkeypatch.setattr(
        CockpitScreen, "notify_toast", lambda _self, text, **_kwargs: toasts.append(text)
    )

    async def _body() -> None:
        async with CockpitApp().run_test(headless=True) as pilot:
            cockpit = pilot.app.screen
            assert isinstance(cockpit, CockpitScreen)
            await pilot.app.push_screen(HelpModal())
            await pilot.pause()
            assert isinstance(pilot.app.screen, HelpModal)

            cockpit.query_one(ChatView)._apply_event(_PERMISSION_EVENT)
            await pilot.pause()
            assert isinstance(pilot.app.screen, ApprovalModal)

            await pilot.press("y")
            await pilot.pause()
            assert isinstance(pilot.app.screen, HelpModal)

    asyncio.run(_body())
    assert decisions == [("req-1", "allow_once")]
    assert len(toasts) == 1
    assert toasts[0].endswith("allowed once")


def test_pending_permission_keeps_the_submitted_turn_visible_and_responsive(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """BB-194: a pending permission must not block TUI rendering on the chat POST."""
    send_threads: list[int] = []
    send_started = threading.Event()
    release_send = threading.Event()
    prompt = "delete the temporary report"

    def _start_session(_self: CockpitData) -> str:
        return "session-1"

    def _send(_self: CockpitData, _session_id: str, _text: str) -> dict[str, object]:
        send_threads.append(threading.get_ident())
        send_started.set()
        release_send.wait(timeout=2)
        return {}

    def _stream(
        _self: CockpitData,
        _session_id: str,
        after: int = 0,
        stop_event: threading.Event | None = None,
    ) -> Iterator[RuntimeEvent]:
        yield _PERMISSION_EVENT

    monkeypatch.setattr(CockpitData, "start_session", _start_session)
    monkeypatch.setattr(CockpitData, "send", _send)
    monkeypatch.setattr(CockpitData, "stream", _stream)

    async def _body() -> None:
        async with CockpitApp().run_test(headless=True) as pilot:
            data = pilot.app.cockpit_data
            data._client = object()
            ui_thread = threading.get_ident()
            chat = pilot.app.screen.query_one("#view-chat")
            composer = pilot.app.screen.query_one("#chat-composer")
            composer.value = prompt
            await pilot.press("enter")
            await pilot.pause(0.1)

            try:
                transcript = str(
                    getattr(chat.query_one("#chat-transcript").content, "plain", "")
                )
                assert prompt in transcript
                assert isinstance(pilot.app.screen, ApprovalModal)
                assert send_started.is_set()
                assert not release_send.is_set()
                assert send_threads[0] != ui_thread
            finally:
                release_send.set()

    asyncio.run(_body())
