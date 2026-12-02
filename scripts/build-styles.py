from pathlib import Path
import json
root=Path(__file__).resolve().parent.parent
sources=json.loads((root/'styles-manifest.json').read_text())
(root/'site.css').write_text('\n'.join((root/name).read_text() for name in sources))
