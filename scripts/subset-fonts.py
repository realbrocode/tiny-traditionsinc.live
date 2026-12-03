"""Build the web fonts in app/fonts/*.woff2 from the TTF sources next to them.

Needs: pip install fonttools brotli
Run:   python3 scripts/subset-fonts.py

- Lilita One, Fredoka, Figtree: Latin + Latin Extended (family names like Zoë or Łukasz),
  punctuation, and a few symbols the games use. Variable axes are kept.
- Unbounded (the logo wordmark only): pinned to weight 600 and cut to lowercase letters,
  which takes it from ~780 KB to a few KB.
"""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

FONTS = Path(__file__).resolve().parent.parent / 'app' / 'fonts'
LATIN = ('U+0000-024F,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,'
         'U+2190-2193,U+2212,U+2713,U+FEFF,U+FFFD')

def build(src: str, unicodes: str, pin=None, text=None):
    font = TTFont(FONTS / src)
    if pin:
        font = instancer.instantiateVariableFont(font, pin)
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=subset.parse_unicodes(unicodes) if unicodes else [], text=text or '')
    sub.subset(font)
    out = FONTS / (Path(src).stem + '.woff2')
    font.flavor = 'woff2'
    font.save(out)
    print(f'{src} -> {out.name}: {(FONTS / src).stat().st_size // 1024} KB -> {out.stat().st_size // 1024} KB')

build('LilitaOne-Regular.ttf', LATIN)
build('Fredoka-VF.ttf', LATIN)
build('Figtree-VF.ttf', LATIN)
build('Unbounded-VF.ttf', 'U+0020', pin={'wght': 600}, text='abcdefghijklmnopqrstuvwxyz')
