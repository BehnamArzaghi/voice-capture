#!/usr/bin/env python3
"""Fetch the evening's sound beds into sounds/klankbeeld/ (the studio plays them from there, and renders mix them in).

The beds are field recordings by klankbeeld on freesound.org, each under Attribution 4.0: the credit to klankbeeld and
freesound.org goes with any video that uses them (sounds/klankbeeld/CREDITS.md). The source is each recording's high-quality
Freesound preview (MP3, about 180 kbit/s), which needs no account; what is kept is its first 4 minutes (a render loops that much),
brought to one loudness (-34 LUFS, a static gain with a limiter, so each recording keeps its own dynamics) and encoded at
128 kbit/s, about 3.8 MB a bed. The list is engine.js BEDS and vc.py BEDS.

  python3 tools/fetch_sounds.py               needs freesound.org and cdn.freesound.org to be reachable
  python3 tools/fetch_sounds.py --from DIR    makes the beds from previews already downloaded to DIR as <id>.mp3
"""
import os, re, subprocess, sys, tempfile, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import vc  # noqa: E402

USER = 1648170  # klankbeeld's Freesound user number, as in every preview address
ABOUT = {240108: "meadow-land summer ambience NL 140603_0262: afternoon meadow, birds in the trees, buzzing insects",
         238734: "meadow near city NL Moerputten 140525_0254: a reserve just before sunset, birdsong everywhere",
         189324: "evening songs at a field's edge, Cromvoirt",
         639744: "a quiet polder on a summer evening, insects and crickets, Hedikhuizen",
         690282: "village field night 1051PM 220811_0495: far crickets, light wind in the corn"}


KEEP_SEC, TARGET = 240, -34.0


def make_bed(src, dest):
    """The first 4 minutes of a preview at -34 LUFS (measured over those minutes), 128 kbit/s MP3."""
    r = subprocess.run(["ffmpeg", "-t", str(KEEP_SEC), "-i", src, "-af", "ebur128=framelog=quiet", "-f", "null", "-"], capture_output=True, text=True).stderr
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", r); gain = TARGET - float(m[-1]) if m else 0.0
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-t", str(KEEP_SEC), "-i", src, "-af", f"volume={gain:.2f}dB,alimiter=limit=0.89",
                    "-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "128k", dest], check=True)
    return gain


def main():
    os.makedirs(vc.SOUND_DIR, exist_ok=True)
    src_dir = sys.argv[sys.argv.index("--from") + 1] if "--from" in sys.argv else tempfile.mkdtemp()
    lines = ["# The evening's sound", "", "Field recordings by klankbeeld (https://freesound.org/people/klankbeeld/) on freesound.org,",
             "each under Creative Commons Attribution 4.0. Credit klankbeeld and freesound.org in any work that uses them.", ""]
    for bid, u, _ in vc.BEDS:
        dest = os.path.join(vc.SOUND_DIR, f"{bid}.mp3"); raw = os.path.join(src_dir, f"{bid}.mp3")
        url = f"https://cdn.freesound.org/previews/{bid // 1000}/{bid}_{USER}-hq.mp3"
        if not (os.path.exists(raw) and os.path.getsize(raw) > 10000):
            data = urllib.request.urlopen(url, timeout=600).read()
            if len(data) < 10000:
                sys.exit(f"{url}: only {len(data)} bytes")
            open(raw, "wb").write(data)
        g = make_bed(raw, dest)
        print(f"{bid}.mp3  {os.path.getsize(dest) / 1e6:.1f} MB  gain {g:+.1f} dB  (hour {u})")
        lines.append(f"- {bid}.mp3: {ABOUT.get(bid, '')}. https://freesound.org/s/{bid}/ (Attribution 4.0)")
    lines += ["", "Changes: from each recording's Freesound preview, the first four minutes (or the whole, when shorter), its level",
              "raised or lowered to one loudness with a limiter, and encoded as 128 kbit/s MP3 (tools/fetch_sounds.py)."]
    open(os.path.join(vc.SOUND_DIR, "CREDITS.md"), "w").write("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
