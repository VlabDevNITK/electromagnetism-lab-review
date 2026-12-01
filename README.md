# Electromagnetism Lab – Experiment Development and Review

This repository contains the Electromagnetism Lab review website and experiment folders contributed by developers. It follows the **one repository per lab, one folder per experiment** model. The `main` branch is the approved, mentor-facing version.

## Repository structure
- `index.html`, `style.css`, `script.js`: reusable lab review website.
- `config.json`: lab metadata and experiment registry.
- `experiments/<experiment-id>/`: individual experiment content.
- `.github/workflows/deploy.yml`: pull-request validation and GitHub Pages deployment.
- `validate.py`: required-file and quiz JSON validation.

## Current setup
The lab is initialized with no experiments. The `experiments` array in `config.json` is intentionally empty until the first experiment is submitted, reviewed and registered by the lab administrator. Do not add placeholder or sample experiments.

## Local preview
Run `python -m http.server 8000` from the repository root, then open `http://localhost:8000`. Do not open `index.html` directly using `file://`; browsers block fetch requests to local files.

## GitHub setup
1. In repository Settings → Pages, select **GitHub Actions** as the build and deployment source.
2. Protect `main`: require a Pull Request, require the `validate` workflow to pass, and restrict direct pushes to administrators.
3. Add developers as collaborators with the minimum required permissions.
4. Developers create individual branches and submit Pull Requests targeting `main`.
5. The administrator reviews changes, registers approved experiments in `config.json`, and merges the Pull Request.
6. A successful push or merge to `main` triggers deployment.

## Developer branch and folder naming
Branch: `developer/<developer-id>/<experiment-id>`
Folder: `experiments/<experiment-id>/`

See `CONTRIBUTING.md` for submission instructions.

## Preview URLs
- Lab homepage: `https://<owner>.github.io/<repository>/`
- Specific experiment: `https://<owner>.github.io/<repository>/?experiment=<experiment-id>`

An experiment appears on the website only after it is registered in `config.json` and the approved change is merged into `main`.
