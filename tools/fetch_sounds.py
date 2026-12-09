#!/usr/bin/env python3
"""Fetch the evening's sound beds into sounds/klankbeeld/ (the studio plays them from there, and renders mix them in).

The beds are field recordings by klankbeeld on freesound.org, each under Attribution 4.0: the credit to klankbeeld and
freesound.org goes with any video that uses them (sounds/klankbeeld/CREDITS.md). The files are Freesound's high-quality
previews (MP3, about 128 kbit/s), which need no account. The list is engine.js BEDS and vc.py BEDS.

  python3 tools/fetch_sounds.py          needs freesound.org and cdn.freesound.org to be reachable
"""
import os, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import vc  # noqa: E402

USER = 1648170  # klankbeeld's Freesound user number, as in every preview address
ABOUT = {240108: "meadow-land summer ambience NL 140603_0262: afternoon meadow, birds in the trees, buzzing insects",
         238734: "meadow near city NL Moerputten 140525_0254: a reserve just before sunset, birdsong everywhere",
         189324: "evening songs at a field's edge, Cromvoirt",
         639744: "a quiet polder on a summer evening, insects and crickets, Hedikhuizen",
         690282: "village field night 1051PM 220811_0495: far crickets, light wind in the corn"}


def main():
    os.makedirs(vc.SOUND_DIR, exist_ok=True)
    lines = ["# The evening's sound", "", "Field recordings by klankbeeld (https://freesound.org/people/klankbeeld/) on freesound.org,",
             "each under Creative Commons Attribution 4.0. Credit klankbeeld and freesound.org in any work that uses them.", ""]
    for bid, u, _ in vc.BEDS:
        dest = os.path.join(vc.SOUND_DIR, f"{bid}.mp3")
        url = f"https://cdn.freesound.org/previews/{bid // 1000}/{bid}_{USER}-hq.mp3"
        if not (os.path.exists(dest) and os.path.getsize(dest) > 10000):
            data = urllib.request.urlopen(url, timeout=120).read()
            if len(data) < 10000:
                sys.exit(f"{url}: only {len(data)} bytes")
            open(dest, "wb").write(data)
        print(f"{bid}.mp3  {os.path.getsize(dest) / 1e6:.1f} MB  (hour {u})")
        lines.append(f"- {bid}.mp3: {ABOUT.get(bid, '')}. https://freesound.org/s/{bid}/ (preview MP3; Attribution 4.0)")
    open(os.path.join(vc.SOUND_DIR, "CREDITS.md"), "w").write("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
