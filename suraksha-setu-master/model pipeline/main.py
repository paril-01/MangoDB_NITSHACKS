"""Entry point demonstrating the disaster verification pipeline."""

from __future__ import annotations

import json
from datetime import datetime, timezone

from dotenv import load_dotenv

from pipeline import VerificationPipeline


def main() -> None:
    load_dotenv()

    pipeline = VerificationPipeline(
        model_id="setu-tuhi8/2",
        class_names=["earthquake", "flood", "normal", "tsunami", "wildfire"],
    )

    user_report = {
        "image_path": "data/flood.jpg",
        "latitude": 19.2856,  # Coastal suburb near Mumbai, India
        "longitude": 72.8691,
        "timestamp": datetime.now(timezone.utc),
    }

    result = pipeline.run(user_report)
    print(json.dumps(result, indent=2, default=str))


if __name__ == "__main__":
    main()
