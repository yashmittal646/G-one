"""Write the API schema to frontend/src/api/openapi.json (the frontend generates its types from it).

    .venv\\Scripts\\python -m scripts.export_openapi
"""

import json
import os

os.environ.setdefault("RUN_SCHEDULER", "false")

from app.config import BASE_DIR  # noqa: E402
from app.main import app  # noqa: E402

out = BASE_DIR.parent / "frontend" / "src" / "api" / "openapi.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(app.openapi(), indent=1), encoding="utf-8")
print(f"wrote {out}")
