# Nomogram maker

PyNomo for the browser. The PyNomo engine is ported to JavaScript, so nomograms are drawn on your own
computer while you edit them. Python and LaTeX are not needed, and nothing is sent to a server.

## Use it

    cd web
    npm install
    npm run dev        # work on the app
    npm run build      # makes dist/index.html, one file that also works when opened from disk
    npm test

The "Web app" workflow in GitHub Actions runs the tests. Start it by hand with "publish" ticked to put the
app on GitHub Pages. For that, set Settings > Pages > Source to "GitHub Actions" first.

## What it does

- **All of PyNomo's drawing**: block types 1 to 10, tags, transformations, isopleths, every scale type,
  extra titles and texts, plain axes (`Nomo_Axis`) and circular slide rules.
- **Runs PyNomo scripts.** The document of the app is an ordinary PyNomo script. Open a `.py` file, change it
  in the form or as code, and save it. It still runs in Python.
- **Edit** with a live drawing. Click a scale to open its settings. Drag titles to move them.
- **Read values**: drag an index line over the nomogram, or type values, and the rest follows.
- **Export** to PDF, SVG, EPS and PNG, at true size or on a chosen paper.
- **Share** a nomogram as a link that holds the whole script.
- Undo, autosave, LaTeX labels, 53 worked examples, light and dark theme, phones.

## How it is built

| Folder | Contents |
| --- | --- |
| `src/engine` | The port of PyNomo: scales, blocks, isopleths, transformations |
| `src/python` | An interpreter for the part of Python that PyNomo scripts use |
| `src/render` | Labels (MathJax) and the SVG, PDF and EPS writers |
| `src/model` | Edits to the script text, form fields, reading values |
| `src/ui` | The screen (Preact) |

Scripts run in the interpreter, never as JavaScript, so a shared link cannot run code in the page. Available
modules are `math`, `numpy` (common functions), `scipy.constants`, `pyx` (colours, units, text settings) and `pynomo`.

## Checked against the original

`test/fixtures` holds what the Python version draws for all 53 examples and 5 extra scripts, recorded with
`tools/dump_reference.py`. The tests compare lines, labels and positions within 0.05 cm.

The web version differs on purpose in these places:

- Type 3 works with three scales, scale optimization works with current SciPy versions, circular slide rules
  work, and contour titles show for an odd number of contours. These fail or are hidden in Python 3.
- An index line in the loan example ends on its scales. In Python it runs off the paper.
- Offset index lines point the right way when blocks are at an angle.
- Where two label positions are equally good, the choice can differ. In Python, rounding errors decide it.
- When one curve serves several scales, a solved value is never one that is already set, and two equal
  values give the line that touches the curve. Python takes the first crossing.
- Labels support what MathJax supports. LaTeX packages and `text.preamble` are ignored.

Licence: GPL version 3 or later, like PyNomo.
