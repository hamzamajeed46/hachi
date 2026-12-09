from __future__ import annotations

from typing import Any

import pytest

from hachi.core.llm import GeminiClient, Message, create_llm_client


@pytest.mark.parametrize(
    "provider_config",
    [
        {
            "kind": "gemini",
            "model": "gemini-3.6-flash",
            "api_key_env": "GEMINI_API_KEY",
        },
        {
            "kind": "openai-compatible",
            "model": "gemini-3.6-flash",
            "base_url": "https://generativelanguage.googleapis.com/v1beta/openai",
            "api_key_env": "GEMINI_API_KEY",
        },
    ],
)
def test_gemini_configuration_uses_native_client(
    provider_config: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "AQ.test-key")
    client = create_llm_client(provider_config)
    try:
        assert isinstance(client, GeminiClient)
        url, headers, _ = client._payload(
            [Message(role="user", content="Hello")],
            system_prompt=None,
            tools=None,
            dynamic_system=None,
        )
        assert url.endswith("/v1beta/models/gemini-3.6-flash:generateContent")
        assert headers["x-goog-api-key"] == "AQ.test-key"
        assert "authorization" not in {key.lower() for key in headers}
    finally:
        client.close()


def test_gemini_request_adapts_tools_and_system_instructions() -> None:
    client = GeminiClient(model="gemini-3.6-flash", api_key="AQ.test-key")
    try:
        _, _, payload = client._payload(
            [Message(role="user", content="Find a file")],
            system_prompt="Use tools when needed.",
            dynamic_system="Current time: noon.",
            tools=[
                {
                    "name": "find_file",
                    "description": "Find a file.",
                    "input_schema": {
                        "type": "object",
                        "properties": {"name": {"type": "string"}},
                        "required": ["name"],
                    },
                }
            ],
        )
        assert payload["systemInstruction"]["parts"][0]["text"] == (
            "Use tools when needed.\n\nCurrent time: noon."
        )
        assert payload["tools"][0]["functionDeclarations"][0]["name"] == "find_file"
        assert payload["toolConfig"]["functionCallingConfig"]["mode"] == "AUTO"
    finally:
        client.close()


def test_gemini_tool_call_preserves_thought_signature_for_followup() -> None:
    response: dict[str, Any] = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {
                            "functionCall": {
                                "name": "find_file",
                                "args": {"name": "notes.txt"},
                            },
                            "thoughtSignature": "signature-value",
                        }
                    ]
                }
            }
        ]
    }
    parsed = GeminiClient._parse_response(response)
    call = parsed.tool_calls[0]
    assistant_message = Message(
        role="assistant",
        content=[
            {
                "type": "tool_use",
                "id": call.id,
                "name": call.name,
                "input": call.input,
                "provider_data": call.provider_data,
            }
        ],
    )
    tool_result = Message(
        role="user",
        content=[
            {
                "type": "tool_result",
                "tool_use_id": call.id,
                "content": "Found notes.txt",
            }
        ],
    )

    contents = GeminiClient._contents([assistant_message, tool_result])
    assert contents[0]["parts"][0]["thoughtSignature"] == "signature-value"
    assert contents[1]["parts"][0]["functionResponse"]["name"] == "find_file"
