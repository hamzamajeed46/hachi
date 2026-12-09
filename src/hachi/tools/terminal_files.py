"""Permission-checked terminal commands that remove files and directories."""

from __future__ import annotations

import os
import shutil
from pathlib import Path
from typing import Any

_DELETE_COMMANDS = frozenset(
    {"rm", "del", "erase", "remove-item", "ri", "rmdir", "rd"}
)
_POWERSHELL_COMMANDS = frozenset({"remove-item", "ri"})
_DIRECTORY_COMMANDS = frozenset({"rmdir", "rd"})


def run_delete_command(
    executable: str,
    arguments: list[str],
    cwd: Path,
    gate: Any | None = None,
) -> str | None:
    """Run a supported delete command, returning None for other commands."""
    if executable not in _DELETE_COMMANDS:
        return None

    arguments = [
        argument[1:-1]
        if len(argument) >= 2 and argument[0] == argument[-1] and argument[0] in "\"'"
        else argument
        for argument in arguments
    ]
    powershell = executable in _POWERSHELL_COMMANDS
    targets: list[str] = []
    recursive = False
    path_option = False
    for argument in arguments:
        option = argument.lower()
        if path_option:
            targets.append(argument)
            path_option = False
        elif powershell and option in {"-path", "-literalpath"}:
            path_option = True
        elif powershell and option.startswith(("-path:", "-literalpath:")):
            targets.append(argument.split(":", 1)[1])
        elif option in {"-r", "-rf", "--recursive", "-recurse"} or (
            os.name == "nt" and option == "/s"
        ):
            recursive = True
        elif option in {"-f", "-force", "-confirm", "-whatif", "-verbose"} or (
            os.name == "nt" and option in {"/f", "/q"}
        ):
            continue
        elif argument.startswith("-") or (os.name == "nt" and option in {"/q", "/f"}):
            continue
        else:
            targets.append(argument)

    if path_option:
        return "Error: Remove-Item requires a path after -Path or -LiteralPath."
    if not targets:
        return f"Error: {executable} requires at least one path."

    resolved_targets: list[Path] = []
    for raw_target in targets:
        target = Path(raw_target)
        if not target.is_absolute():
            target = cwd / target
        try:
            target = target.parent.resolve() / target.name
        except OSError as exc:
            return f"Error: Cannot resolve '{target}': {exc}."

        if gate is not None:
            decision = gate.check_path(str(target), "delete")
            if not decision.allowed:
                return f"Permission Denied: {decision.reason}"

        if not target.exists() and not target.is_symlink():
            return f"Error: '{target}' does not exist."
        if (
            target.is_dir()
            and not target.is_symlink()
            and not recursive
            and executable not in _DIRECTORY_COMMANDS
        ):
            return f"Error: '{target}' is a directory. Use -Recurse to remove directories."
        resolved_targets.append(target)

    for target in resolved_targets:
        try:
            if target.is_dir() and not target.is_symlink():
                if recursive:
                    shutil.rmtree(target)
                else:
                    target.rmdir()
            else:
                target.unlink()
        except OSError as exc:
            return f"Error removing '{target}': {exc}."

    removed = ", ".join(str(target) for target in resolved_targets)
    return f"--- STDOUT ---\nRemoved: {removed}\n\nExit Code: 0"
