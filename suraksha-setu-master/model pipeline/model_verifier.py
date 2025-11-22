"""Model verifier leveraging the Roboflow inference API."""

from __future__ import annotations

import logging
import os
from typing import TYPE_CHECKING, Any, Dict, List, Optional

import requests

try:  # pragma: no cover - optional dependency
    from inference_sdk import InferenceHTTPClient  # type: ignore
except ImportError:  # pragma: no cover
    InferenceHTTPClient = None

if TYPE_CHECKING:  # pragma: no cover
    from inference_sdk import InferenceHTTPClient as _InferenceHTTPClient  # type: ignore
else:  # pragma: no cover
    _InferenceHTTPClient = Any


LOGGER = logging.getLogger(__name__)


class ModelVerifier:
    """Runs the custom-trained Roboflow model to detect disasters."""

    def __init__(self, model_id: str, class_names: List[str], api_url: Optional[str] = None) -> None:
        self.model_id = model_id
        self.class_names = class_names

        self.api_key = os.getenv("ROBOFLOW_API_KEY")
        self.api_url = api_url or os.getenv("ROBOFLOW_API_URL", "https://serverless.roboflow.com")
        self.client: Optional[_InferenceHTTPClient] = self._build_client()

    def analyze_image(self, image_path: str) -> Dict[str, float]:
        if not os.path.exists(image_path):
            LOGGER.warning("Image not found at '%s'; defaulting to normal result.", image_path)
            return {"class": "normal", "confidence": 1.0}

        if not self.api_key:
            LOGGER.warning("ROBOFLOW_API_KEY not set; defaulting detection to normal.")
            return {"class": "normal", "confidence": 1.0}

        try:
            response = self._run_inference(image_path)
        except Exception as exc:  # noqa: BLE001
            LOGGER.error("Roboflow inference failed: %s", exc)
            return {"class": "normal", "confidence": 1.0}

        detections = self._post_process(response)
        if not detections:
            return {"class": "normal", "confidence": 1.0}

        best_detection = max(detections, key=lambda d: d["confidence"])
        return {
            "class": best_detection["class"],
            "confidence": round(float(best_detection["confidence"]), 2),
        }

    def _run_inference(self, image_path: str) -> Dict[str, Any]:
        if self.client is not None:
            return self.client.infer(image_path, model_id=self.model_id)  # type: ignore[call-arg]
        return self._infer_via_http(image_path)

    def _post_process(self, response: Dict[str, object]) -> List[Dict[str, float]]:
        predictions = response.get("predictions") if isinstance(response, dict) else None
        if not isinstance(predictions, list):
            LOGGER.debug("Roboflow response missing predictions: %s", response)
            return []

        detections: List[Dict[str, float]] = []
        for pred in predictions:
            if not isinstance(pred, dict):
                continue

            confidence = float(pred.get("confidence", 0.0))
            if confidence < 0.5:
                continue

            class_name = pred.get("class")
            if not class_name and "class_id" in pred:
                class_idx = int(pred["class_id"])
                class_name = self.class_names[class_idx] if 0 <= class_idx < len(self.class_names) else f"class_{class_idx}"

            if not class_name:
                class_name = "unknown"

            detections.append({
                "class": str(class_name),
                "confidence": confidence,
            })

        return detections

    def _build_client(self) -> Optional[_InferenceHTTPClient]:
        if not self.api_key:
            return None

        if InferenceHTTPClient is None:
            LOGGER.info("inference-sdk not available; falling back to direct HTTP requests.")
            return None

        try:
            return InferenceHTTPClient(api_url=self.api_url, api_key=self.api_key)
        except Exception as exc:  # noqa: BLE001
            LOGGER.error("Failed to initialise Roboflow client: %s", exc)
            return None

    def _infer_via_http(self, image_path: str) -> Dict[str, Any]:
        endpoint = f"{self.api_url.rstrip('/')}/{self.model_id}"
        params = {"api_key": self.api_key}
        with open(image_path, "rb") as image_file:
            response = requests.post(endpoint, params=params, files={"file": image_file}, timeout=30)
        response.raise_for_status()
        return response.json()
