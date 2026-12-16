"""Palette-agnostic, hardened photo-treatment worker package."""

from .errors import (
    EngineSubprocessError,
    HardExcludedProviderError,
    ImageIngestError,
    PhotoTreatmentError,
    SchemaValidationError,
    SegmentationError,
    SvgLimitError,
    WorkerBusyError,
)
from .schema import (
    CUT_MODES,
    CUT_PROFILES,
    HARD_EXCLUDED_PROVIDERS,
    MEDIUM_ENGINES,
    MEDIUM_IDS,
    MODEL_PROFILES,
    SEGMENTATION_PROVIDERS,
    derive_seed_u31,
    parse_band_palette,
    parse_look_recipe,
    resolve_palette,
)

__version__ = "0.1.0"

__all__ = [
    "CUT_MODES",
    "CUT_PROFILES",
    "HARD_EXCLUDED_PROVIDERS",
    "MEDIUM_ENGINES",
    "MEDIUM_IDS",
    "MODEL_PROFILES",
    "SEGMENTATION_PROVIDERS",
    "EngineSubprocessError",
    "HardExcludedProviderError",
    "ImageIngestError",
    "PhotoTreatmentError",
    "SchemaValidationError",
    "SegmentationError",
    "SvgLimitError",
    "WorkerBusyError",
    "derive_seed_u31",
    "parse_band_palette",
    "parse_look_recipe",
    "resolve_palette",
]
