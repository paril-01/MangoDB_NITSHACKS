"""News-based corroboration for detected disasters."""

from __future__ import annotations

import os
from datetime import datetime, timedelta
from typing import Dict, Optional

import requests


class NewsVerifier:
    """Queries NewsData.io for recent articles related to the detected disaster."""
    API_ENDPOINT = "https://newsdata.io/api/1/news"
    API_LATEST = "https://newsdata.io/api/1/latest"

    KEYWORDS = {
        "flood": "flood OR inundation",
        "earthquake": "earthquake OR tremor OR seismic",
        "tsunami": "tsunami OR tidal wave",
        "wildfire": "wildfire OR bushfire OR forest fire",
        "cyclone": "cyclone OR typhoon OR hurricane",
    }

    def __init__(self) -> None:
        self.api_key: Optional[str] = os.getenv("NEWS_API_KEY")
        # Optional filters and behavior from env
        self.country: Optional[str] = os.getenv("NEWS_COUNTRY")  # e.g., "in"
        self.use_latest: bool = os.getenv("NEWS_USE_LATEST", "").strip().lower() in {"1", "true", "yes"}
        # Optional string appended to the query, e.g., a city or state name
        self.location_hint: Optional[str] = os.getenv("NEWS_LOCATION_HINT")

    def check(self, detected_class: str, timestamp: datetime) -> Dict[str, object]:
        if not isinstance(timestamp, datetime):
            try:
                timestamp = datetime.fromisoformat(str(timestamp))
            except ValueError as exc:
                return {
                    "is_relevant": False,
                    "details": f"Invalid timestamp provided: {exc}",
                }

        if not self.api_key:
            return {
                "is_relevant": False,
                "details": "News API key not configured.",
            }

        # Compose the query; allow a location hint if provided (acts like AND)
        keywords = self.KEYWORDS.get(detected_class, detected_class)
        if self.location_hint:
            keywords = f"({keywords}) AND ({self.location_hint})"
        end_time = timestamp
        start_time = end_time - timedelta(hours=6)

        # Base params shared across requests
        base_params = {
            "apikey": self.api_key,
            "language": "en",
        }
        if self.country:
            base_params["country"] = self.country

        data = None
        try:
            if self.use_latest:
                # Directly use the /latest endpoint if configured
                latest_params = {**base_params, "q": keywords}
                response = requests.get(self.API_LATEST, params=latest_params, timeout=10)
                response.raise_for_status()
                data = response.json()
            else:
                # First attempt: /news with a 6h window (may not be supported on free plans)
                window_params = {
                    **base_params,
                    "q": keywords,
                    "from": start_time.isoformat(timespec="seconds"),
                    "to": end_time.isoformat(timespec="seconds"),
                }
                response = requests.get(self.API_ENDPOINT, params=window_params, timeout=10)
                if response.status_code == 422:
                    # Fallback 1: remove date filters on /news
                    fallback_params = {**base_params, "q": keywords}
                    response = requests.get(self.API_ENDPOINT, params=fallback_params, timeout=10)
                    if response.status_code == 422:
                        # Fallback 2: use /latest endpoint
                        latest_params = {**base_params, "q": keywords}
                        response = requests.get(self.API_LATEST, params=latest_params, timeout=10)
                response.raise_for_status()
                data = response.json()
        except requests.RequestException as exc:
            return {
                "is_relevant": False,
                "details": f"News API request failed: {exc}",
            }

        total_articles = (
            data.get("totalResults")
            or data.get("totalArticles")
            or (len(data.get("results", [])) if isinstance(data.get("results"), list) else 0)
        )

        is_relevant = bool(total_articles and total_articles > 0)
        return {
            "is_relevant": is_relevant,
            "details": f"Found {total_articles or 0} related articles.",
        }
