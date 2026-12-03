"""IBM Plex Sans for Typst from Varimargo's own variable web font: one static file per weight."""
import sys

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

source, out = sys.argv[1], sys.argv[2]
for weight, name in ((400, "Regular"), (500, "Medium"), (600, "SemiBold")):
    font = instancer.instantiateVariableFont(TTFont(source), {a.axisTag: weight if a.axisTag == "wght" else a.defaultValue for a in TTFont(source)["fvar"].axes})
    font.flavor = None
    font["OS/2"].usWeightClass = weight
    names = {1: "IBM Plex Sans", 16: "IBM Plex Sans", 2: name, 17: name, 4: f"IBMPlexSans-{name}", 6: f"IBMPlexSans-{name}"}
    for record in font["name"].names:
        record.string = names.get(record.nameID, record.string)
    font.save(f"{out}/IBMPlexSans-{name}.ttf")
