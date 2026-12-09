"""Builds the static Geologica font files used by the app.

Input: the files/ folder of the npm package @fontsource-variable/geologica (variable woff2 subsets).
Usage: python3 scripts/build-fonts.py <fontsource>/files apps/mobile/assets/fonts
Needs: pip install fonttools brotli

React Native cannot set variable-font axes, so we freeze the weights and the SHRP (sharp corners)
axis we need into static TTFs: Geologica-* for body text, GeologicaSharp-* for headings.
"""
import sys, os
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.merge import Merger
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
import tempfile
tmp = tempfile.mkdtemp()
subsets = ["latin", "latin-ext"]
for f in TTFont(f"{src}/geologica-latin-full-normal.woff2")["fvar"].axes:
    print(f.axisTag, f.minValue, f.defaultValue, f.maxValue)
specs = {
  "Geologica-Regular": dict(wght=400, SHRP=0, CRSV=0, slnt=0),
  "Geologica-Medium": dict(wght=550, SHRP=0, CRSV=0, slnt=0),
  "Geologica-SemiBold": dict(wght=600, SHRP=0, CRSV=0, slnt=0),
  "Geologica-Bold": dict(wght=700, SHRP=0, CRSV=0, slnt=0),
  "GeologicaSharp-SemiBold": dict(wght=650, SHRP=100, CRSV=0, slnt=0),
  "GeologicaSharp-Bold": dict(wght=720, SHRP=100, CRSV=0, slnt=0),
}
for name, loc in specs.items():
    parts = []
    for s in subsets:
        f = TTFont(f"{src}/geologica-{s}-full-normal.woff2")
        inst = instancer.instantiateVariableFont(f, loc)
        inst.flavor = None
        p = f"{tmp}/{name}-{s}.ttf"
        inst.save(p); parts.append(p)
    merged = Merger().merge(parts)
    # set family/style names so platforms register distinct fonts
    nt = merged["name"]
    fam = name.split("-")[0]; sty = name.split("-")[1]
    for rec in list(nt.names):
        if rec.nameID in (1, 2, 4, 6, 16, 17):
            nt.removeNames(nameID=rec.nameID)
    nt.setName(fam, 1, 3, 1, 0x409); nt.setName(sty, 2, 3, 1, 0x409)
    nt.setName(f"{fam} {sty}", 4, 3, 1, 0x409); nt.setName(name, 6, 3, 1, 0x409)
    merged.save(f"{out}/{name}.ttf")
    cmap = merged.getBestCmap()
    assert all(ord(c) in cmap for c in "ąęłśżźćńóĄĘŁŚŻŹĆŃÓ–’„”…"), name
    print(name, os.path.getsize(f"{out}/{name}.ttf"))
