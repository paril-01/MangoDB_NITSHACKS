"""LLM helper that synthesises verifier outputs into a narrative assessment.

This implementation uses the Gemini REST API via `requests` to avoid gRPC
dependencies that may not be available on newer Python versions.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Any, Dict, Optional

import requests

LOGGER = logging.getLogger(__name__)


class LLMReporter:
    """Generates a natural-language summary of the verification results."""

    def __init__(self, model_name: str = "gemini-2.5-flash") -> None:
        # Allow overrides via environment variables.
        self.model_name = os.getenv("GEMINI_MODEL", model_name)
        self.api_key = os.getenv("GEMINI_API_KEY")
        self.use_sdk = os.getenv("GEMINI_USE_SDK", "").strip().lower() in {"1", "true", "yes"}

    def summarize(self, detection: Dict[str, Any], checks: Dict[str, Any], report: Dict[str, Any], score: int) -> Optional[str]:
        # Allow disabling LLM summarization via env flag.
        if os.getenv("GEMINI_DISABLE", "").strip().lower() in {"1", "true", "yes"}:
            return None
        if not self.api_key:
            LOGGER.warning("GEMINI_API_KEY not set; LLM summaries disabled.")
            return None

        payload = {
            "detection": detection,
            "checks": checks,
            "report": report,
            "confidence_score": score,
        }

        system_prompt = (
            "You are an emergency-response analyst. Review the structured data below and craft a concise "
            "assessment (120 words max) covering: detected disaster type, corroborating evidence, "
            "confidence level (0-100), and recommended next action. Be factual and note any missing signals."
        )

        content = (
            system_prompt
            + "\n\nStructured data:\n"
            + json.dumps(payload, default=str, indent=2)
        )

        # Prefer the new google-genai SDK if enabled (and installed)
        if self.use_sdk:
            try:  # lazy import so it's truly optional
                from google import genai  # type: ignore

                client = genai.Client(api_key=self.api_key)
                resp = client.models.generate_content(
                    model=self.model_name,
                    contents=content,
                )
                text = getattr(resp, "text", None)
                if text:
                    return text.strip()
                # Some responses may present content parts
                candidates = getattr(resp, "candidates", None)
                if isinstance(candidates, list) and candidates:
                    parts = candidates[0].get("content", {}).get("parts", [])
                    texts = [p.get("text", "") for p in parts if isinstance(p, dict)]
                    combined = "\n".join(t for t in texts if t).strip()
                    if combined:
                        return combined
            except Exception as exc:  # noqa: BLE001
                LOGGER.error("Gemini SDK call failed, falling back to REST: %s", exc)

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model_name}:generateContent"
        headers = {"Content-Type": "application/json"}
        body = {
            "contents": [
                {
                    "parts": [
                        {"text": content},
                    ]
                }
            ]
        }

        try:
            resp = requests.post(url, params={"key": self.api_key}, headers=headers, json=body, timeout=10)
            resp.raise_for_status()
        except Exception as exc:  # noqa: BLE001
            LOGGER.error("Gemini REST call failed: %s", exc)
            return None

        try:
            data = resp.json()
        except Exception as exc:  # noqa: BLE001
            LOGGER.error("Gemini response was not JSON: %s", exc)
            return None

        # Extract the first candidate text
        try:
            candidates = data.get("candidates") or []
            if not candidates:
                LOGGER.debug("Gemini returned no candidates: %s", data)
                return None
            parts = candidates[0].get("content", {}).get("parts", [])
            texts = [p.get("text", "") for p in parts if isinstance(p, dict)]
            text = "\n".join(t for t in texts if t).strip()
            return text or None
        except Exception as exc:  # noqa: BLE001
            LOGGER.error("Failed to parse Gemini response: %s", exc)
            return None
