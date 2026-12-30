"""Builds src/assets/fonts/*.woff2 from the official fonts. Needed again only for a new symbol or weight.

    pip install fonttools brotli
    npm pack inter-ui @fontsource-variable/jetbrains-mono @fontsource-variable/fraunces     (unpack each into <packages>/<name>/)
    python scripts/build-fonts.py <packages>

Built 2026-12-30 from inter-ui 4.1.1, jetbrains-mono 6.0.1 and fraunces 6.0.2. LATIN and SYMBOLS are the
unicode-range lines of @font-face in src/styles/index.css: change both together.
"""
import glob
import io
import os
import sys

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

LATIN = '0000-00FF 0131 0152-0153 02BB-02BC 02C6 02DA 02DC 2000-206F 20AC 20B1 2122 2212 2215'
# What the question bank writes outside $...$: raised and lowered digits, Greek, signs and arrows. Not the root:
# Inter's is short and reads as a tick ("\u221A73"), so that one is the maths font's.
SYMBOLS = '0100-017F 0233 02B0-02B8 02E1-02E3 0370-03FF 1D43-1D6A 2070-209F 2113 2126 2150-215E 2190-21FF 2202 2206 220F 2211 221E 222B 2248 2260 2264-2265 2713 2717'
FEATURES = ['kern', 'mark', 'mkmk', 'ccmp', 'locl', 'calt', 'liga', 'rvrn', 'tnum']
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'fonts')


def characters(ranges):
    for part in ranges.split():
        first, last = (part.split('-') * 2)[:2]
        yield from range(int(first, 16), int(last, 16) + 1)


def build(source, axes, ranges, name):
    font = instantiateVariableFont(TTFont(glob.glob(os.path.join(sys.argv[1], source), recursive=True)[0]), axes)
    font.flavor = None
    written = io.BytesIO()  # the subsetter needs the narrowed tables written out first
    font.save(written)
    written.seek(0)
    font = TTFont(written)
    options = Options()
    options.layout_features = FEATURES
    options.hinting = False
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=set(characters(ranges)) & set(font.getBestCmap()))
    subsetter.subset(font)
    font.flavor = 'woff2'
    font.save(os.path.join(OUT, f'{name}.woff2'))


INTER = 'inter-ui*/**/variable/InterVariable.woff2'
build(INTER, {'opsz': 14, 'wght': (400, 400, 700)}, LATIN, 'inter-latin')
build(INTER, {'opsz': 14, 'wght': (400, 400, 700)}, SYMBOLS, 'inter-symbols')
build('*jetbrains-mono*/**/jetbrains-mono-latin-wght-normal.woff2', {'wght': (400, 400, 600)}, LATIN, 'jetbrains-mono-latin')
build('*fraunces*/**/fraunces-latin-opsz-normal.woff2', {'wght': 500}, LATIN, 'fraunces-latin')
