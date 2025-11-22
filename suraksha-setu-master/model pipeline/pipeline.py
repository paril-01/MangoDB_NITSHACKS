"""Disaster verification pipeline orchestrating multiple corroboration signals."""

from __future__ import annotations

from typing import Any, Dict, List

from verifiers import (
    LLMReporter,
    ModelVerifier,
    NewsVerifier,
    SeismicVerifier,
    WeatherVerifier,
)


class VerificationPipeline:
    """Coordinates the verification workflow for user-submitted disaster reports."""

    def __init__(self, model_id: str, class_names: List[str], model_api_url: str | None = None) -> None:
        self.model_verifier = ModelVerifier(model_id=model_id, class_names=class_names, api_url=model_api_url)
        self.weather_verifier = WeatherVerifier()
        self.news_verifier = NewsVerifier()
        self.seismic_verifier = SeismicVerifier()
        self.llm_reporter = LLMReporter()

    def run(self, report: Dict[str, Any]) -> Dict[str, Any]:
        image_path = report.get("image_path")
        latitude = report.get("latitude")
        longitude = report.get("longitude")
        timestamp = report.get("timestamp")

        detection = self.model_verifier.analyze_image(image_path)

        report_section = {
            "image_path": image_path,
            "latitude": latitude,
            "longitude": longitude,
            "timestamp": timestamp,
        }

        if detection.get("class") == "normal":
            baseline_verdict = "No disaster indicators detected."
            llm_verdict = self.llm_reporter.summarize(detection, {}, report_section, 10)
            final_verdict = llm_verdict or baseline_verdict
            return {
                "report": report_section,
                "detection": detection,
                "checks": {},
                "score": 10,
                "verdict": final_verdict,
                "baseline_verdict": baseline_verdict,
                "llm_used": bool(llm_verdict),
            }

        weather_check = self.weather_verifier.check(latitude, longitude, detection["class"])
        news_check = self.news_verifier.check(detection["class"], timestamp)
        seismic_check = self.seismic_verifier.check(latitude, longitude, timestamp)

        checks = {
            "weather": weather_check,
            "news": news_check,
            "seismic": seismic_check,
        }

        score = self._calculate_confidence(detection, checks)
        baseline_verdict = self._generate_verdict(score)

        llm_verdict = self.llm_reporter.summarize(detection, checks, report_section, score)
        final_verdict = llm_verdict or baseline_verdict

        return {
            "report": report_section,
            "detection": detection,
            "checks": checks,
            "score": score,
            "verdict": final_verdict,
            "baseline_verdict": baseline_verdict,
            "llm_used": bool(llm_verdict),
        }

    def _calculate_confidence(self, detection: Dict[str, Any], checks: Dict[str, Dict[str, Any]]) -> int:
        detection_conf = float(detection.get("confidence", 0.0))
        score = detection_conf * 40

        if detection.get("class") == "earthquake" and checks.get("seismic", {}).get("is_relevant"):
            score += 40

        if checks.get("weather", {}).get("is_severe"):
            score += 20

        if checks.get("news", {}).get("is_relevant"):
            score += 15

        score = max(0, min(100, score))
        return int(round(score))

    @staticmethod
    def _generate_verdict(score: int) -> str:
        if score >= 75:
            return "High confidence disaster verification."
        if score >= 40:
            return "Moderate confidence; manual review recommended."
        return "Low confidence; insufficient corroborating evidence."
