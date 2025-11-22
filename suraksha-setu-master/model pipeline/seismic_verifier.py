"""Seismic corroboration using the USGS Earthquake API."""

from __future__ import annotations

import math
from datetime import datetime, timedelta
from typing import Dict

import requests


class SeismicVerifier:
    """Fetches nearby seismic events to confirm earthquake reports."""

    API_ENDPOINT = "https://earthquake.usgs.gov/fdsnws/event/1/query"

    def check(self, lat: float, lon: float, timestamp: datetime) -> Dict[str, object]:
        if not isinstance(timestamp, datetime):
            try:
                timestamp = datetime.fromisoformat(str(timestamp))
            except ValueError as exc:
                return {
                    "is_relevant": False,
                    "details": f"Invalid timestamp provided: {exc}",
                }

        params = {
            "format": "geojson",
            "starttime": (timestamp - timedelta(hours=1)).isoformat(timespec="seconds"),
            "endtime": (timestamp + timedelta(hours=1)).isoformat(timespec="seconds"),
            "latitude": lat,
            "longitude": lon,
            "maxradiuskm": 200,
            "minmagnitude": 4.0,
            "orderby": "magnitude",
        }

        try:
            response = requests.get(self.API_ENDPOINT, params=params, timeout=10)
            response.raise_for_status()
        except requests.RequestException as exc:
            return {
                "is_relevant": False,
                "details": f"USGS API request failed: {exc}",
            }

        data = response.json()
        features = data.get("features", [])

        if not features:
            return {
                "is_relevant": False,
                "details": "No significant earthquakes detected near the reported location.",
            }

        top_event = features[0]
        properties = top_event.get("properties", {})
        geometry = top_event.get("geometry", {})
        coordinates = geometry.get("coordinates", [None, None])

        event_lon, event_lat = coordinates[0], coordinates[1]
        magnitude = properties.get("mag", 0.0)

        distance_km = self._haversine_distance(lat, lon, event_lat, event_lon)

        return {
            "is_relevant": True,
            "details": f"Found a magnitude {magnitude:.1f} earthquake {distance_km:.0f} km away.",
        }

    @staticmethod
    def _haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        """Calculate the great-circle distance between two points on Earth."""
        if None in (lat1, lon1, lat2, lon2):
            return math.inf

        radius = 6371.0  # Earth radius in kilometers
        lat1_rad, lon1_rad = math.radians(lat1), math.radians(lon1)
        lat2_rad, lon2_rad = math.radians(lat2), math.radians(lon2)

        dlat = lat2_rad - lat1_rad
        dlon = lon2_rad - lon1_rad

        a = (
            math.sin(dlat / 2) ** 2
            + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(dlon / 2) ** 2
        )
        c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
        return radius * c
