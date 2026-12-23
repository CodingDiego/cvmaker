# Resume fonts

The preview and PDF use the same unmodified, static TTF files. Word uses the matching system fonts from `src/lib/font-config.ts`. All families are licensed under the SIL Open Font License 1.1. The copyright notices and licenses are alongside the fonts.

| Family | Source | Word |
| --- | --- | --- |
| Liberation Sans, Serif, Mono | [Debian 2.1.5-3](https://deb.debian.org/debian/pool/main/f/fonts-liberation/fonts-liberation_2.1.5-3_all.deb) | Arial, Times New Roman, Courier New |
| Carlito | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/carlito) | Calibri |
| Caladea | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/caladea) | Cambria |
| Gelasio | [Google Fonts 1.007](https://github.com/google/fonts/tree/cb927e07c4bf27b1e5922e1de4a6aef627e60080/ofl/gelasio) | Georgia |

After changing a TTF, regenerate `advances.json` from this directory using Python and fontTools. The shared line breaker reads this small table synchronously, including during static rendering.

```python
from fontTools.ttLib import TTFont
from pathlib import Path
import json

metrics = {}
for path in sorted(Path(".").glob("*.ttf")):
    font = TTFont(path)
    groups = {}
    for code, glyph in font.getBestCmap().items():
        if code < 32 or 127 <= code <= 159:
            continue
        width = font["hmtx"][glyph][0]
        groups[width] = groups.get(width, "") + chr(code)
    metrics[path.stem.removeprefix("Liberation")] = [font["head"].unitsPerEm, groups]

Path("advances.json").write_text(
    json.dumps(metrics, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8"
)
```
