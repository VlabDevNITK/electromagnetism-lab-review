# Contributing experiments to the Electromagnetism Lab

## Repository model
This repository contains the Electromagnetism Lab website and multiple experiment folders. The `main` branch is the approved, mentor-facing version. Each developer works on the experiment assigned to them.

## Before starting
1. Confirm your assigned experiment title and experiment ID with the lab administrator.
2. Use the `development-experiment-template` repository as the content template. Do not copy the Chemistry pilot experiment folders.

## Developer workflow
1. Clone this lab repository.
2. Create a branch for your assigned experiment: `developer/<developer-id>/<experiment-id>`.
3. Add your experiment under `experiments/<experiment-id>/`.
4. Keep the required filenames and `simulation/index.html` entry point exactly as specified in the template.
5. Include all simulation assets using relative paths. Test the simulation locally before submitting.
6. Push your branch and open a Pull Request targeting `main`.
7. In the Pull Request description, include the experiment title, experiment ID, developer ID and a short testing note.
8. Wait for automated validation and administrator review. Do not merge your own Pull Request.

## Required experiment files
- `aim.md`
- `theory.md`
- `pretest.json`
- `procedure.md`
- `simulation/index.html` and all simulation assets
- `posttest.json`
- `references.md`
- `contributors.md`

## Configuration and publication
The lab administrator maintains the root `config.json`. Developers should not edit it unless explicitly instructed. An experiment appears on the mentor-facing website only after the administrator has reviewed the Pull Request, registered the experiment in `config.json`, and merged the approved changes into `main`.

## Important
- Do not edit `index.html`, `script.js` or `style.css` unless specifically assigned.
- Do not edit another developer's experiment folder.
- Do not commit secrets, API keys or private information.
- The mentor-facing GitHub Pages site is public. Only submit content approved for public access.
- Do not upload directly to `main`; use a branch and Pull Request.
