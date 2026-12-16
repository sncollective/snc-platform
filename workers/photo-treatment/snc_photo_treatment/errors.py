"""Typed, serializable failures for every untrusted worker boundary."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class ValidationIssue:
    """The machine-stable subset of a shared-schema validation issue."""

    code: str
    path: tuple[str | int, ...]
    message: str

    def as_dict(self) -> dict[str, Any]:
        return {"code": self.code, "path": list(self.path), "message": self.message}


class PhotoTreatmentError(Exception):
    """Base exception carrying a stable code and non-sensitive structured details."""

    def __init__(self, code: str, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.details = details or {}

    def as_dict(self) -> dict[str, Any]:
        return {"code": self.code, "message": self.message, "details": self.details}


class SchemaValidationError(PhotoTreatmentError):
    """Input did not match the canonical shared palette or recipe contract."""

    def __init__(self, issues: list[ValidationIssue]) -> None:
        self.issues = issues
        super().__init__(
            "SCHEMA_VALIDATION_FAILED",
            "Photo-treatment input failed schema validation",
            {"issues": [issue.as_dict() for issue in issues]},
        )


class HardExcludedProviderError(PhotoTreatmentError):
    """A model or tool matched the shared license exclusion contract."""

    def __init__(self, provider: str) -> None:
        super().__init__(
            "HARD_EXCLUDED_PROVIDER",
            "The requested provider is excluded by the platform license contract",
            {"provider": provider},
        )


class ImageIngestError(PhotoTreatmentError):
    """A staged image or confined path was unsafe or undecodable."""


class SegmentationError(PhotoTreatmentError):
    """Segmentation was unavailable, invalid, or failed closed."""


class EngineSubprocessError(PhotoTreatmentError):
    """A native print engine could not produce a trustworthy result."""


class SvgLimitError(PhotoTreatmentError):
    """A vector artifact exceeded its deterministic complexity bounds."""


class WorkerBusyError(PhotoTreatmentError):
    """The single active worker slot was already owned by another attempt."""

    def __init__(self, message: str = "The photo-treatment worker is busy") -> None:
        super().__init__("WORKER_MUTEX_BUSY", message)
