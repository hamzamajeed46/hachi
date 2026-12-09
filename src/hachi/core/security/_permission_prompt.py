"""System prompt wording for sessions with interactive permission approval."""


def interactive_permission_prompt(base_prompt: str) -> str:
    """Replace static delete restrictions with the interactive approval rule."""
    lines = [
        "Delete operations require user approval."
        if line.startswith("Delete Operations: DISABLED")
        else line
        for line in base_prompt.splitlines()
    ]
    return "\n".join(lines)
