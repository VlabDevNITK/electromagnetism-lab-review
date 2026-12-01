#!/usr/bin/env python3
"""Validate lab configuration and experiment structure before merge/deployment."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REQUIRED = [
    "aim.md", "theory.md", "pretest.json", "procedure.md",
    "simulation/index.html", "posttest.json", "references.md", "contributors.md"
]
errors = []
config_file = ROOT / "config.json"

try:
    config = json.loads(config_file.read_text(encoding="utf-8"))
except Exception as exc:
    print(f"ERROR: config.json is invalid: {exc}")
    sys.exit(1)

lab = config.get("lab")
if not isinstance(lab, dict) or not lab.get("id") or not lab.get("title"):
    errors.append("config.json must contain non-empty lab.id and lab.title.")

experiments = config.get("experiments")
if not isinstance(experiments, list):
    errors.append("config.json must contain an experiments array.")
else:
    seen = set()
    for exp in experiments:
        if not isinstance(exp, dict):
            errors.append(f"Experiment entry must be an object: {exp!r}")
            continue
        exp_id, title, rel = exp.get("id", ""), exp.get("title", ""), exp.get("path", "")
        if not all(isinstance(v, str) and v.strip() for v in (exp_id, title, rel)):
            errors.append(f"Experiment entry is missing a valid id, title or path: {exp!r}")
            continue
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", exp_id):
            errors.append(f"{exp_id}: id must use lowercase letters, numbers and hyphens only.")
        if exp_id in seen:
            errors.append(f"Duplicate experiment id: {exp_id}")
        seen.add(exp_id)
        folder = (ROOT / rel).resolve()
        if ROOT.resolve() not in folder.parents:
            errors.append(f"{exp_id}: path must remain inside the repository.")
            continue
        if not folder.is_dir():
            errors.append(f"{exp_id}: experiment folder does not exist: {rel}")
            continue
        for required in REQUIRED:
            if not (folder / required).is_file():
                errors.append(f"{exp_id}: required file missing: {required}")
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
