"""uv run --with fonttools --with brotli share/signs.py FOLDER: makes site/font/signs-*.woff2 from the npm package @fontsource/iosevka.

Iosevka draws the arrows and triangles two cells wide. A terminal gives them one, so they get smaller here.
"""

import sys
from pathlib import Path

from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

SITE = Path(__file__).parents[1] / "site/font"
CELL = 500

for weight in (400, 700):
	font = TTFont(Path(sys.argv[1]) / f"iosevka-extra-{weight}-normal.woff2")
	latin = TTFont(Path(sys.argv[1]) / f"iosevka-latin-{weight}-normal.woff2")
	options = Options(layout_features=[], flavor="woff2")
	parts = []
	for source, signs in ((font, "▾▸←→│▏"), (latin, "↑↓")):
		subset = Subsetter(options)
		subset.populate(text=signs)
		subset.subset(source)
		glyphs, table = source.getGlyphSet(), source["glyf"]
		for name in source.getBestCmap().values():
			width = source["hmtx"][name][0]
			if width == CELL:
				continue
			shape = table[name]
			shape.recalcBounds(table)
			scale = min(1, 0.9 * CELL / (shape.xMax - shape.xMin))
			middle = [(shape.xMin + shape.xMax) / 2, (shape.yMin + shape.yMax) / 2]
			pen = TTGlyphPen(None)
			glyphs[name].draw(
				TransformPen(pen, (scale, 0, 0, scale, CELL / 2 - scale * middle[0], middle[1] * (1 - scale)))
			)
			new = pen.glyph()
			new.recalcBounds(table)
			parts.append((source, name, new))
	for source, name, new in parts:
		source["glyf"][name] = new
		source["hmtx"][name] = (CELL, new.xMin)
	for source, kind in ((font, "signs"), (latin, "arrows")):
		source.flavor = "woff2"
		source.save(SITE / f"{kind}-{weight}.woff2")
