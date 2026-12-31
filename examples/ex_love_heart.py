"""
    ex_love_heart.py

    Better together: how long does a chore take when two people share it?

    1 / together = 1 / me + 1 / you

    A line from my time to your time, the two edges of the heart, crosses the
    line through the middle at the time it takes together. The same heart works
    for resistors in parallel, though they do not appreciate it.

    How it works:
        Three scales that start at the tip of the heart, 45 degrees apart. The
        middle one is longer by 2 cos(45) = 1.41.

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


EDGE = 12.0  # length of the straight edges of the heart in cm
UNIT = 1.14  # cm per hour on the edges
S = math.sqrt(0.5)

red = pyx.color.rgb(0.75, 0.05, 0.20)
dark = pyx.color.rgb(0.45, 0.02, 0.15)


def edge_marks(distance):
    return (every(1, 10, 1, 0.38, True, distance, size.normalsize) + every(0.5, 9.5, 1, 0.27)
            + every(0.25, 4.75, 0.25, 0.15) + every(5.1, 9.9, 0.2, 0.15))


def me_x(t):
    return -UNIT * S * t


def you_x(t):
    return UNIT * S * t


def edge_y(t):
    return UNIT * S * t


def both_x(t):
    return 0.0


def both_y(t):
    return 2.0 * UNIT * S * t


me = scale('Me alone (hours)', 0.25, 10.0, me_x, edge_y, 'none',
           ticks(0.25, 10.0, me_x, edge_y, 1, edge_marks(0.72), dark))
you = scale('You alone (hours)', 0.25, 10.0, you_x, edge_y, 'none',
            ticks(0.25, 10.0, you_x, edge_y, -1, edge_marks(0.72), dark))
minutes = [(m / 60.0, 0.25, '%d' % m, 0.5, size.footnotesize) for m in range(30, 301, 30)]
together = scale('Together (hours)', 0.12, 5.0, both_x, both_y, 'none',
                 ticks(0.12, 5.0, both_x, both_y, -1,
                       every(1, 5, 1, 0.38, True, 0.65, size.normalsize) + every(0.5, 4.5, 1, 0.27)
                       + every(0.3, 4.9, 0.1, 0.13), red, along=False)
                 + ticks(0.12, 5.0, both_x, both_y, 1, minutes, red, along=False))


def background(c):
    # two half circles on the upper edges of a square that stands on its corner
    points = [(0.0, 0.0)]
    h = EDGE * S / 2.0
    for x, first in ((h, -45), (-h, 45)):
        for i in range(61):
            t = math.radians(first + 3 * i)
            points.append((x + EDGE / 2.0 * math.cos(t), 3.0 * h + EDGE / 2.0 * math.sin(t)))
    c.fill(curve(points), [pyx.color.rgb(1.0, 0.86, 0.89)])
    c.stroke(curve(points), [red, pyx.style.linewidth.THIck])
    # a shine on the left
    shine = [(-h + 5.2 * math.cos(math.radians(a)), 3.0 * h + 5.2 * math.sin(math.radians(a))) for a in range(115, 171, 5)]
    c.stroke(pyx.path.path(pyx.path.moveto(*shine[0]), *[pyx.path.lineto(*p) for p in shine[1:]]),
             [pyx.color.rgb(1.0, 1.0, 1.0), pyx.style.linewidth(0.35), pyx.style.linecap.round])


def foreground(c):
    write(c, 0, 13.0, 'Better Together', size.Huge, red)
    write(c, 0, 12.0, 'a nomogram for shared chores', size.large, dark)
    write(c, 0, 9.35, 'Together', size.large, red)
    write(c, -0.75, 8.75, 'minutes', size.footnotesize, red)
    write(c, 0.75, 8.75, 'hours', size.footnotesize, red)
    d = 1.55
    write(c, -5.0 - d * S, 5.0 - d * S, 'Me, alone (hours)', size.large, dark, angle=-45.0)
    write(c, 5.0 + d * S, 5.0 - d * S, 'You, alone (hours)', size.large, dark, angle=45.0)
    write(c, 0, -1.0, 'Dishes: 3 hours for me, 6 for you, 2 for us', size.normalsize, dark)


chore = {
    'block_type': 'type_9',
    'f1_params': me,
    'f2_params': together,
    'f3_params': you,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[3.0, 'x', 6.0]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_love_heart.pdf',
    'paper_width': 17.0,
    'paper_height': 17.0,
    'block_params': [chore],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Blue', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
