# Partial experiment content support

Replace the repository's existing `script.js` and `validate.py` with the files in this package.

## Mark an experiment as simulation-only

Add `"contentMode": "simulation-only"` to the relevant experiment object in `config.json`. Example:

```json
{
  "id": "demonstration-of-three-phase-ac-generation",
  "title": "Demonstration of Three-phase AC Generation",
  "path": "./experiments/demonstration-of-three-phase-ac-generation",
  "enabled": true,
  "contentMode": "simulation-only"
}
```

For simulation-only experiments, `simulation/index.html` is required. Other tabs are hidden, the simulation remains accessible, and validation does not require missing content files.

For complete experiments, omit `contentMode` or set it to `"complete"`; all original required files remain mandatory.

**Do not replace your existing `config.json` with this example.** Add the property to the existing entries, preserving each real experiment ID, title, and path.
