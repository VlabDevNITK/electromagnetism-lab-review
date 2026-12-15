#!/usr/bin/env python3
"""Validate lab configuration and experiment content.

contentMode may be "complete" (default) or "simulation-only".
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
COMPLETE_REQUIRED = [
    "aim.md", "theory.md", "pretest.json", "procedure.md",
    "simulation/index.html", "posttest.json", "references.md", "contributors.md"
]
SIMULATION_REQUIRED = ["simulation/index.html"]
errors = []

try:
    config = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
except Exception as exc:
    print(f"ERROR: config.json is invalid: {exc}")
    sys.exit(1)

lab = config.get("lab")
if not isinstance(lab, dict) or not lab.get("id") or not lab.get("title"):
    errors.append("config.json must contain lab.id and lab.title.")

experiments = config.get("experiments")
if not isinstance(experiments, list) or not experiments:
    errors.append("config.json must contain a non-empty experiments array.")
else:
    seen = set()
    for exp in experiments:
        if not isinstance(exp, dict):
            errors.append(f"Invalid experiment entry (expected object): {exp!r}")
            continue
        exp_id, title, rel = exp.get("id", ""), exp.get("title", ""), exp.get("path", "")
        mode = exp.get("contentMode", "complete")
        if not exp_id or not title or not rel:
            errors.append(f"Experiment entry is missing id, title or path: {exp}")
            continue
        if exp_id in seen:
            errors.append(f"Duplicate experiment id: {exp_id}")
        seen.add(exp_id)
        if mode not in ("complete", "simulation-only"):
            errors.append(f"{exp_id}: unsupported contentMode {mode!r}; use 'complete' or 'simulation-only'.")
            continue
        folder = (ROOT / rel).resolve()
        if ROOT.resolve() not in folder.parents:
            errors.append(f"{exp_id}: path must remain inside the repository.")
            continue
        if not folder.is_dir():
            errors.append(f"{exp_id}: experiment folder does not exist: {rel}")
            continue
        required = SIMULATION_REQUIRED if mode == "simulation-only" else COMPLETE_REQUIRED
        for name in required:
            if not (folder / name).is_file():
                errors.append(f"{exp_id}: required file missing: {name}")
        for quiz_name in ("pretest.json", "posttest.json"):
            target = folder / quiz_name
            if target.is_file():
                try:
                    quiz = json.loads(target.read_text(encoding="utf-8"))
                    if not isinstance(quiz, dict) or not isinstance(quiz.get("questions"), list):
                        errors.append(f"{exp_id}: {quiz_name} must contain a questions array.")
                except Exception as exc:
                    errors.append(f"{exp_id}: invalid {quiz_name}: {exc}")

if errors:
    print("Lab validation FAILED:")
    for error in errors:
        print(f" - {error}")
    sys.exit(1)
print(f"Lab validation passed: {len(experiments)} experiment(s) configured.")
