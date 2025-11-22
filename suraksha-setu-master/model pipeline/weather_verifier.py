"""Weather-based corroboration for detected disasters."""

from __future__ import annotations

import os
from typing import Dict, Optional

import requests


class WeatherVerifier:
    """Uses OpenWeatherMap current weather data to confirm severe conditions."""

    API_ENDPOINT = "https://api.openweathermap.org/data/2.5/weather"

    def __init__(self) -> None:
        self.api_key: Optional[str] = os.getenv("OPENWEATHERMAP_API_KEY")

    def check(self, lat: float, lon: float, detected_class: str) -> Dict[str, object]:
        if not self.api_key:
            return {
                "is_severe": False,
                "details": "OpenWeatherMap API key not configured.",
            }

        params = {
            "lat": lat,
            "lon": lon,
            "appid": self.api_key,
            "units": "metric",
        }

        try:
            response = requests.get(self.API_ENDPOINT, params=params, timeout=10)
            response.raise_for_status()
        except requests.RequestException as exc:
            return {
                "is_severe": False,
                "details": f"Weather API request failed: {exc}",
            }

        data = response.json()
        weather_conditions = data.get("weather", [])
        primary_condition = weather_conditions[0]["main"] if weather_conditions else "Unknown"
        rain_data = data.get("rain", {})
        rain_1h = float(rain_data.get("1h", 0.0))
        wind = data.get("wind", {})
        wind_speed = float(wind.get("speed", 0.0))

        if detected_class == "flood":
            if primary_condition.lower() == "rain" and rain_1h > 10:
                return {
                    "is_severe": True,
                    "details": f"Heavy rain detected (1h rainfall: {rain_1h}mm).",
                }
            return {
                "is_severe": False,
                "details": f"Weather condition '{primary_condition}' with rainfall {rain_1h}mm is not indicative of severe flooding.",
            }

        if detected_class == "earthquake":
            if wind_speed > 25:
                return {
                    "is_severe": True,
                    "details": f"Cyclonic winds detected (speed: {wind_speed} m/s).",
                }
            return {
                "is_severe": False,
                "details": f"Wind speed {wind_speed} m/s does not corroborate structural damage.",
            }

        return {
            "is_severe": False,
            "details": f"No weather rule defined for '{detected_class}'.",
        }
