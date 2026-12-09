"""Request options for OpenAI-compatible model endpoints."""

import httpx


def chat_completion_reasoning_effort(base_url: str, model: str) -> str | None:
    """Choose reasoning effort required for function tools on Chat Completions."""
    is_direct_openai = base_url == "https://api.openai.com/v1"
    is_gpt_56 = model.lower().startswith("gpt-5.6")
    if is_direct_openai and is_gpt_56:
        return "none"
    return None


def chat_completion_token_limit_parameter(base_url: str, model: str) -> str:
    """Return the token-limit field accepted by the selected model endpoint."""
    is_direct_openai = base_url == "https://api.openai.com/v1"
    is_gpt_56 = model.lower().startswith("gpt-5.6")
    if is_direct_openai and is_gpt_56:
        return "max_completion_tokens"
    return "max_tokens"


def raise_for_status_with_detail(response: httpx.Response) -> None:
    """Raise HTTP status errors with the provider's structured error detail."""
    try:
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        try:
            response.read()
            body = response.json()
        except (httpx.HTTPError, ValueError):
            raise exc from None

        if not isinstance(body, dict):
            raise

        error = body.get("error")
        if not isinstance(error, dict):
            raise

        message = error.get("message")
        if not isinstance(message, str) or not message:
            raise

        details = [message]
        for key in ("param", "code"):
            value = error.get(key)
            if isinstance(value, str) and value:
                details.append(f"{key}={value}")

        raise httpx.HTTPStatusError(
            f"{exc}\nProvider error: {'; '.join(details)}",
            request=exc.request,
            response=exc.response,
        ) from exc
