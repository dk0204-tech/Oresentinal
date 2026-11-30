"""OpenAI-compatible provider adapter. Credentials never leave the backend."""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from typing import Any

import httpx

from app.core.config import get_settings

logger = logging.getLogger("oresentinel.copilot")


class ProviderError(RuntimeError):
    pass


class Provider:
    def __init__(self) -> None:
        settings = get_settings()
        self.base_url = settings.copilot_base_url.rstrip("/")
        self.model = settings.copilot_model
        self.api_key = settings.copilot_api_key
        self.timeout = settings.copilot_timeout_seconds

    @property
    def configured(self) -> bool:
        return bool(self.api_key)

    def _headers(self) -> dict[str, str]:
        if not self.api_key:
            raise ProviderError("No AI provider is configured.")
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

    async def complete(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "model": self.model,
            "messages": messages,
            "temperature": 0.2,
        }
        if tools:
            payload["tools"] = tools
            payload["tool_choice"] = "auto"
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(
                    f"{self.base_url}/chat/completions", json=payload, headers=self._headers()
                )
        except httpx.HTTPError as exc:
            raise ProviderError(f"Provider request failed: {exc.__class__.__name__}") from exc
        if response.status_code == 401:
            raise ProviderError("The configured provider rejected the credentials.")
        if response.status_code == 429:
            raise ProviderError("The provider is rate limiting requests. Try again shortly.")
        if response.status_code >= 400:
            raise ProviderError(f"Provider returned HTTP {response.status_code}.")
        try:
            data = response.json()
        except json.JSONDecodeError as exc:
            raise ProviderError("Provider returned a malformed response.") from exc
        choices = data.get("choices") or []
        if not choices:
            raise ProviderError("Provider returned no choices.")
        return choices[0].get("message", {})

    async def stream(self, messages: list[dict[str, Any]]) -> AsyncIterator[str]:
        payload = {"model": self.model, "messages": messages, "temperature": 0.2, "stream": True}
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                async with client.stream(
                    "POST",
                    f"{self.base_url}/chat/completions",
                    json=payload,
                    headers=self._headers(),
                ) as response:
                    if response.status_code >= 400:
                        raise ProviderError(f"Provider returned HTTP {response.status_code} while streaming.")
                    async for line in response.aiter_lines():
                        if not line or not line.startswith("data:"):
                            continue
                        chunk = line[5:].strip()
                        if chunk == "[DONE]":
                            break
                        try:
                            parsed = json.loads(chunk)
                        except json.JSONDecodeError:
                            continue
                        for choice in parsed.get("choices", []):
                            text = (choice.get("delta") or {}).get("content")
                            if text:
                                yield text
        except httpx.HTTPError as exc:
            raise ProviderError(f"Provider stream failed: {exc.__class__.__name__}") from exc


def get_provider() -> Provider:
    return Provider()
