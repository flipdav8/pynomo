"""
    ex_one_rep_max.py

    One rep max on a loaded barbell: how much could you lift once, if you can
    lift a weight for several repetitions?

    Epley's formula: 1RM = weight * (1 + reps / 30)

    A line from the weight on the outer left plate to the repetitions on the
    right plate crosses the inner left plate at the one rep max.

    How it works:
        log(1RM) = log(weight) + log(1 + reps / 30) on three parallel scales.
        The repetitions change the result little, so their scale is stretched
        most, and that pulls the answer close to the weight, like a plate.

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with this program.  If not, see <http://www.gnu.org/licenses/>.
"""
import sys
import math

import pyx

sys.path.insert(0, "..")
from pynomo.nomographer import Nomographer

black = pyx.color.rgb.black
size = pyx.text.size
middle = pyx.text.valign.middle
center = pyx.text.halign.center
unseen = pyx.color.transparency(1)  # scale titles name the values in the web app; the visible ones are drawn below


# ---------- scales ----------
def scale(title, u_min, u_max, f, g, tag='none', parts=()):
    """a scale through the points f, g in cm, and the pieces that are drawn"""
    return {'title': title, 'u_min': u_min, 'u_max': u_max, 'f': f, 'g': g, 'h': lambda u: 1.0, 'tag': tag,
            'scale_type': 'manual point', 'manual_axis_data': {}, 'grid': False,
            'title_color': unseen, 'extra_params': list(parts)}


def ticks(u_min, u_max, f, g, side, marks, color=black, along=True, align=center):
    """
    pieces of a scale with ticks to the left (side 1) or right (side -1) of the way the scale runs.
    marks: (value, tick length, label, label distance, label size); the first mark at a value counts
    along: labels run along the scale and never stand on their head, otherwise they point away from it
    """
    du = (u_max - u_min) * 1e-6
    rises = g(u_min + du) - g(u_min) > 0
    pieces, done = {}, []
    for u, length, label, distance, text_size in marks:
        if '%.6g' % u in done:
            continue
        done.append('%.6g' % u)
        dx, dy = f(u + du) - f(u), g(u + du) - g(u)
        turn = 0.0
        if along and dy != 0:
            turn = 90.0 if dx / dy > 0 else -90.0
        pieces.setdefault(turn, {})[u] = [label, {'manual_relative_line': [(0.0, length)],
                                                  'manual_relative_text_pos': (0.0, distance),
                                                  'manual_text_align': [middle, align, text_size]}]
    return [{'u_min': u_min, 'u_max': u_max, 'scale_type': 'manual line',
             'tick_side': 'left' if rises == (side > 0) else 'right', 'extra_angle': turn,
             'manual_axis_data': data, 'axis_color': color, 'text_color': color,
             'linewidth_main': pyx.style.linewidth.thick} for turn, data in pieces.items()]


def every(first, last, step, length, labelled=False, distance=0.0, text_size=size.small, unit=1.0, form='%g'):
    """evenly spaced marks; unit converts the label's unit to the unit of the scale"""
    n = int(round((last - first) / float(step)))
    values = [first + i * step for i in range(n + 1)]
    return [(v * unit, length, form % v if labelled else '', distance, text_size) for v in values]


# ---------- drawing ----------
def write(c, x, y, text, text_size=size.normalsize, color=black, align=center, angle=0.0):
    c.text(x, y, r'\textsf{%s}' % text, [middle, align, text_size, pyx.trafo.rotate(angle), color])


def curve(points):
    """a closed outline through points"""
    path = pyx.path
    return path.path(path.moveto(*points[0]), *([path.lineto(*p) for p in points[1:]] + [path.closepath()]))


X_WEIGHT, X_REPS = 0.0, 20.0
HEIGHT = 16.0  # of the weight scale in cm
MIDDLE_WEIGHT = math.sqrt(30.0 * 300.0)  # these two are at the height of the bar
MIDDLE_FACTOR = math.sqrt((1 + 2 / 30.0) * (1 + 15 / 30.0))
A = HEIGHT / math.log(300.0 / 30.0)  # cm per unit of the logarithm
B = 13.0 / math.log((1 + 15 / 30.0) / (1 + 2 / 30.0))
X_MAX = X_WEIGHT + (X_REPS - X_WEIGHT) * A / (A + B)
KG = 0.45359237  # of a pound

blue = pyx.color.rgb(0.10, 0.27, 0.55)
red = pyx.color.rgb(0.72, 0.10, 0.12)
green = pyx.color.rgb(0.05, 0.38, 0.20)


def reps_y(r):
    return B * math.log((1 + r / 30.0) / MIDDLE_FACTOR)


def weight_x(w):
    return X_WEIGHT


def weight_y(w):
    return A * math.log(w / MIDDLE_WEIGHT)


def max_x(m):
    return X_MAX


def max_y(m):
    return A * B / (A + B) * math.log(m / MIDDLE_WEIGHT / MIDDLE_FACTOR)


def load_marks(first, last, unit=1.0):
    """marks for kilograms (unit 1) or pounds"""
    marks = []
    for lo, hi, step in ((first, 100, 10), (120, 200, 20), (250, last, 50)):
        marks += every(lo, hi, step, 0.3, True, 0.62, size.footnotesize, unit)
    return marks + every(first, 100, 5, 0.2, unit=unit) + every(100, 200, 10, 0.2, unit=unit) + every(200, last, 10, 0.12, unit=unit)


weight = scale('Weight (kg)', 30.0, 300.0, weight_x, weight_y, 'none',
               ticks(30.0, 300.0, weight_x, weight_y, 1, load_marks(30, 300), blue, along=False)
               + ticks(30.0, 300.0, weight_x, weight_y, -1, load_marks(70, 650, KG), blue, along=False))
one_rep_max = scale('One rep max (kg)', 32.0, 450.0, max_x, max_y, 'none',
                    ticks(32.0, 450.0, max_x, max_y, 1, load_marks(40, 450), red, along=False)
                    + ticks(32.0, 450.0, max_x, max_y, -1, load_marks(80, 950, KG), red, along=False))
percent = [(30.0 * (100.0 / p - 1.0), 0.3, r'%d\%%' % p, 0.7, size.footnotesize) for p in (92, 90, 85, 80, 75, 70, 67)]
reps = scale('Repetitions', 2.0, 15.0, lambda r: X_REPS, reps_y, 'none',
             ticks(2.0, 15.0, lambda r: X_REPS, reps_y, 1, every(2, 15, 1, 0.3, True, 0.6), green, along=False)
             + ticks(2.0, 15.0, lambda r: X_REPS, reps_y, -1, percent, green, along=False))


def plate(c, x, width, height, color, edge):
    """a bumper plate seen from the side"""
    r, w, h = 0.35, width / 2.0, height / 2.0
    points = []
    for cx, cy, start in ((x + w - r, h - r, 0), (x - w + r, h - r, 90), (x - w + r, r - h, 180), (x + w - r, r - h, 270)):
        for i in range(10):
            t = math.radians(start + 10 * i)
            points.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    c.fill(curve(points), [color])
    c.stroke(curve(points), [edge, pyx.style.linewidth.thick])


def background(c):
    steel, dark = pyx.color.gray(0.80), pyx.color.gray(0.45)
    rect = pyx.path.rect
    c.fill(rect(-2.6, -0.4, 25.2, 0.8), [steel])  # sleeves
    c.stroke(rect(-2.6, -0.4, 25.2, 0.8), [dark])
    c.fill(rect(X_MAX + 2.0, -0.25, 11.0, 0.5), [steel])
    for x in (X_MAX + 1.6, X_REPS - 5.0):  # collars
        c.fill(rect(x, -0.75, 0.45, 1.5), [steel])
        c.stroke(rect(x, -0.75, 0.45, 1.5), [dark])
    for i in range(60):  # knurling
        x = X_MAX + 3.2 + 0.14 * i
        c.stroke(pyx.path.line(x, -0.25, x + 0.12, 0.25), [dark, pyx.style.linewidth.THin])
    plate(c, X_WEIGHT, 2.5, HEIGHT + 1.4, pyx.color.rgb(0.84, 0.90, 0.98), blue)
    plate(c, X_MAX, 2.5, HEIGHT + 1.4, pyx.color.rgb(0.99, 0.87, 0.86), red)
    plate(c, X_REPS, 2.5, HEIGHT + 1.4, pyx.color.rgb(0.86, 0.95, 0.87), green)
    plate(c, X_REPS - 3.2, 2.5, HEIGHT + 1.4, pyx.color.rgb(1.0, 0.95, 0.74), pyx.color.rgb(0.60, 0.45, 0.0))


def foreground(c):
    top = HEIGHT / 2.0 + 1.75
    write(c, X_WEIGHT, top, 'Weight', size.large, blue)
    write(c, X_MAX, top, 'One rep max', size.large, red)
    write(c, X_REPS, top, 'Reps', size.large, green)
    for x, color in ((X_WEIGHT, blue), (X_MAX, red)):
        write(c, x - 0.65, top - 0.65, 'kg', size.footnotesize, color)
        write(c, x + 0.65, top - 0.65, 'lb', size.footnotesize, color)
    write(c, X_REPS + 0.55, top - 0.65, 'of max', size.footnotesize, green)
    write(c, X_REPS - 3.2, 3.2, r'1RM = weight $\times$ (1 + reps / 30)', size.Large, pyx.color.rgb(0.45, 0.33, 0.0),
          angle=90.0)
    x = (X_MAX + X_REPS - 3.2) / 2.0
    write(c, x, 5.6, 'One Rep Max', size.Huge)
    write(c, x, 4.6, 'without the hospital visit', size.large)
    write(c, x, -4.6, 'Line up weight and reps,', size.normalsize)
    write(c, x, -5.15, 'read the red plate.', size.normalsize)
    write(c, x, -6.1, r'100 kg $\times$ 5 reps gives 117 kg', size.normalsize, red)
    write(c, x, -7.05, 'Less reliable above 10 reps', size.footnotesize)


max_block = {
    'block_type': 'type_9',
    'f1_params': weight,
    'f2_params': one_rep_max,
    'f3_params': reps,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[100.0, 'x', 5.0]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_one_rep_max.pdf',
    'paper_width': 25.2,
    'paper_height': 19.0,
    'block_params': [max_block],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
