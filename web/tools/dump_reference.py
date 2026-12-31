"""Record what the original Python pynomo draws, as JSON, for the parity tests.

Usage: python tools/dump_reference.py OUTDIR script.py [script.py ...]

PyX's canvas is replaced by a recorder, so no TeX installation is needed.
Three names that pynomo takes from `scipy` were removed from recent SciPy
releases; they are put back here so the original code runs unmodified.
"""
import io
import contextlib
import json
import math
import os
import sys

import numpy as np
import scipy

for _n in ("arange", "linspace", "sign"):
    if not hasattr(scipy, _n):
        setattr(scipy, _n, getattr(np, _n))

import pyx  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", ".."))

LOG = []


def r(x):
    x = float(x)
    if not math.isfinite(x):
        return None
    return float("%.5g" % x) if abs(x) < 1e-3 else round(x, 4)


def color_of(a):
    if isinstance(a, pyx.color.cmyk):
        return ["cmyk"] + [r(a.c), r(a.m), r(a.y), r(a.k)]
    if isinstance(a, pyx.color.rgb):
        return ["rgb"] + [r(a.r), r(a.g), r(a.b)]
    if isinstance(a, pyx.color.gray):
        return ["gray", r(a.g)]
    return None


def sizes():
    s = pyx.text.size
    return {id(getattr(s, n)): n for n in
            ("tiny", "scriptsize", "footnotesize", "small", "normalsize",
             "large", "Large", "LARGE", "huge", "Huge")}


SIZES = sizes()


def attrs_of(attrs):
    out = {}
    for a in attrs or []:
        c = color_of(a)
        if c:
            out["color"] = c
        elif isinstance(a, pyx.style.linewidth):
            out["lw"] = r(pyx.unit.tocm(a.width))
        elif isinstance(a, pyx.style.linestyle):
            out["dash"] = a.d.pattern
        elif isinstance(a, pyx.style.linecap):
            pass
        elif isinstance(a, pyx.color.transparency):
            out["transparency"] = r(a.value) if hasattr(a, "value") else True
        elif isinstance(a, pyx.deco.arrow):
            out["arrow"] = r(a.size)
        elif isinstance(a, pyx.text.halign) or isinstance(a, pyx.text.boxhalign):
            out["halign"] = r(a.boxhalign)
        elif isinstance(a, pyx.text.flushhalign):
            out["flush"] = r(a.flushhalign)
        elif isinstance(a, pyx.text.valign):
            out["valign"] = r(a.valign)
        elif isinstance(a, pyx.text.parbox_pt):
            out["width"] = r(a.width / (72.27 / 72.0) / 72.0 * 2.54)
        elif id(a) in SIZES:
            out["size"] = SIZES[id(a)]
        elif isinstance(a, pyx.trafo.trafo_pt):
            (m00, _), (m10, _) = a.matrix
            out["angle"] = r(math.degrees(math.atan2(m10, m00)))
        else:
            out.setdefault("other", []).append(type(a).__name__)
    return out


CM = 72 / 2.54


def subpaths(p):
    """Each subpath as [x0, y0, x1, y1, length]."""
    subs, cur, length = [], None, 0.0
    circle = None
    for it in p.pathitems:
        n = type(it).__name__.replace("_pt", "")
        if n == "moveto":
            if cur and len(cur) > 1:
                subs.append(cur)
            cur = [(it.x_pt / CM, it.y_pt / CM)]
        elif n == "lineto":
            cur = cur or []
            cur.append((it.x_pt / CM, it.y_pt / CM))
        elif n == "curveto":
            cur.append((it.x1_pt / CM, it.y1_pt / CM))
            cur.append((it.x2_pt / CM, it.y2_pt / CM))
            cur.append((it.x3_pt / CM, it.y3_pt / CM))
        elif n == "arc":
            circle = (it.x_pt / CM, it.y_pt / CM, it.r_pt / CM)
        elif n == "closepath":
            cur.append(cur[0])
        else:
            raise ValueError(n)
    if circle:
        return {"circle": [r(v) for v in circle]}
    if cur and len(cur) > 1:
        subs.append(cur)
    out = []
    for s in subs:
        length = sum(math.dist(a, b) for a, b in zip(s, s[1:]))
        out.append([r(s[0][0]), r(s[0][1]), r(s[-1][0]), r(s[-1][1]), r(length)])
    return {"subs": out}


class Recorder:
    def stroke(self, path, attrs=()):
        LOG.append(dict(op="stroke", **subpaths(path), **attrs_of(attrs)))

    def fill(self, path, attrs=()):
        LOG.append(dict(op="fill", **subpaths(path), **attrs_of(attrs)))

    def draw(self, path, attrs=()):
        LOG.append(dict(op="draw", **subpaths(path), **attrs_of(attrs)))

    def text(self, x, y, s, attrs=()):
        LOG.append(dict(op="text", x=r(x), y=r(y), s=s, **attrs_of(attrs)))

    def insert(self, *a, **k):
        pass

    def writePDFfile(self, *a, **k):
        pass

    writeEPSfile = writeSVGfile = writePDFfile


class Dummy(Recorder):
    """Scratch canvases that pynomo creates and never shows."""
    def _no(self, *a, **k):
        pass
    stroke = fill = draw = text = _no


from pynomo import nomographer, nomo_wrapper  # noqa: E402


def main():
    outdir = sys.argv[1]
    os.makedirs(outdir, exist_ok=True)
    made = []

    class Canvas:
        def canvas(self):
            # the first canvas made by Nomographer is the one that is drawn
            return Dummy()

    pyx.canvas.canvas = lambda *a, **k: (made.append(1), Dummy())[1]
    orig_init = nomographer.Nomographer.__init__

    def init(self, params):
        real = Recorder()
        state = {"first": True}
        f_code_owner = nomographer.__dict__["Nomo_Wrapper"]

        def factory(*a, **k):
            import inspect
            caller = inspect.stack()[1]
            return real if caller.filename.endswith("nomographer.py") else Dummy()
        pyx.canvas.canvas = factory
        LOG.clear()
        orig_init(self, params)

    nomographer.Nomographer.__init__ = init
    rc = 0
    for script in sys.argv[2:]:
        name = os.path.splitext(os.path.basename(script))[0]
        src = open(script).read()
        LOG.clear()
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                exec(compile(src, script, "exec"), {"__name__": "__main__"})
        except Exception as e:  # keep going, report at the end
            print("FAILED", name, type(e).__name__, e)
            rc = 1
            continue
        with open(os.path.join(outdir, name + ".json"), "w") as f:
            json.dump(LOG, f, separators=(",", ":"))
        print("ok", name, len(LOG))
    return rc


if __name__ == "__main__":
    sys.exit(main())
