"""Browse local folders for permission grants from the web settings UI."""

from __future__ import annotations

import os
from pathlib import Path

from hachi.gateway.control_plane import GatewayProtocolError
from hachi.gateway.schemas.config import BrowseFoldersResponse


def _filesystem_roots() -> list[Path]:
    if os.name != "nt":
        return [Path("/")]

    import ctypes

    drive_mask: int = getattr(ctypes, "windll").kernel32.GetLogicalDrives()
    return [Path(f"{chr(65 + index)}:\\") for index in range(26) if drive_mask & (1 << index)]


def list_folders(path: str | None = None) -> BrowseFoldersResponse:
    """Return filesystem roots or the immediate child folders of a path."""
    if path is None:
        return BrowseFoldersResponse(
            current_path=None,
            parent_path=None,
            directories=[str(root) for root in _filesystem_roots()],
        )

    try:
        current = Path(path).expanduser().resolve(strict=True)
        if not current.is_dir():
            raise GatewayProtocolError("The selected location is not a folder.")
        directories = sorted(
            (entry for entry in current.iterdir() if entry.is_dir() and not entry.is_symlink()),
            key=lambda entry: entry.name.casefold(),
        )
    except (OSError, RuntimeError) as exc:
        raise GatewayProtocolError("The selected folder could not be opened.") from exc

    parent = current.parent if current.parent != current else None
    return BrowseFoldersResponse(
        current_path=str(current),
        parent_path=str(parent) if parent is not None else None,
        directories=[str(directory.resolve()) for directory in directories],
    )
