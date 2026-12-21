from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any
from urllib.parse import urlparse

from models import SourceType


class BaseSourceAdapter(ABC):
    id: SourceType
    label: str
    domains: list[str]
    description: str
    notes: str

    @abstractmethod
    def can_handle(self, url: str) -> bool: ...

    @abstractmethod
    async def extract_from_url(self, url: str) -> dict[str, Any]: ...

    def extract_from_content(self, content: str, source_url: str) -> dict[str, Any]:
        raise NotImplementedError(f"Adapter {self.label} does not support direct content upload.")

    def info(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "label": self.label,
            "domains": self.domains,
            "description": self.description,
            "notes": self.notes,
        }


def get_hostname(url: str) -> str:
    return (urlparse(url).hostname or "").lower()
