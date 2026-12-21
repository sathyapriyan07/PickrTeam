from __future__ import annotations

from adapters.base import BaseSourceAdapter
from adapters.cricbuzz import CricbuzzAdapter
from adapters.cricsheet import CricsheetAdapter
from adapters.espncricinfo import EspnCricinfoAdapter
from adapters.generic_html import GenericHtmlAdapter

ADAPTERS: list[BaseSourceAdapter] = [
    CricsheetAdapter(),
    EspnCricinfoAdapter(),
    CricbuzzAdapter(),
    GenericHtmlAdapter(),
]


def detect_adapter(url: str) -> BaseSourceAdapter:
    for adapter in ADAPTERS:
        if adapter.can_handle(url):
            return adapter
    return ADAPTERS[-1]


def list_adapters() -> list[dict]:
    return [a.info() for a in ADAPTERS]
