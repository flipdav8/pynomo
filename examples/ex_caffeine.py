"""
    ex_caffeine.py

    How much of your coffee is still awake at bedtime?

    caffeine left = caffeine * 0.5^(hours / half-life)

    A line from the caffeine you drank (left side of the cup) through the hours
    on the straw ends at what is still in your body (right side).

    How it works:
        An N chart: the sides of the cup have their zeros at opposite ends, and the straw
        joins them. A line crosses the straw at a point that depends only on the share that
        is left. A change of perspective makes the cup narrower at the bottom, and
        straight lines stay straight.

    Half-life: about 4 hours on average, from 2 to 8 hours between people. The
    straw has hours for 4 on one side and for 8 on the other.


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


DRUNK, LEFT = 400.0, 200.0  # mg at the ends of the scales
HALF_LIFE = 4.0  # hours

ink = pyx.color.rgb(0.24, 0.13, 0.07)
brown = pyx.color.rgb(0.45, 0.22, 0.05)
green = pyx.color.rgb(0.0, 0.36, 0.26)
purple = pyx.color.rgb(0.42, 0.10, 0.45)


def cup(x, y):
    """x from -1 to 1 between the sides, y from 0 to 1 between bottom and rim; the cup gets wider to the rim"""
    d = 1.0 - y / 3.0
    return 4.6 * x / d, 10.6 * y / d


def drunk_x(m):
    return cup(-1.0, m / DRUNK)[0]


def drunk_y(m):
    return cup(-1.0, m / DRUNK)[1]


def left_x(m):
    return cup(1.0, 1.0 - m / LEFT)[0]


def left_y(m):
    return cup(1.0, 1.0 - m / LEFT)[1]


def straw(hours):
    """how far up the straw"""
    r = LEFT / DRUNK * 2.0 ** (hours / HALF_LIFE)
    return r / (1.0 + r)


def straw_x(hours):
    return cup(2.0 * straw(hours) - 1.0, straw(hours))[0]


def straw_y(hours):
    return cup(2.0 * straw(hours) - 1.0, straw(hours))[1]


drunk = scale('Caffeine (mg)', 0.0, DRUNK, drunk_x, drunk_y, 'none',
              ticks(0.0, DRUNK, drunk_x, drunk_y, 1,
                    every(50, 400, 50, 0.4, True, 0.85, size.normalsize) + every(10, 390, 10, 0.22), brown, along=False))
left = scale('Still there (mg)', 0.0, LEFT, left_x, left_y, 'none',
             ticks(0.0, LEFT, left_x, left_y, 1,
                   every(20, 200, 20, 0.4, True, 0.85, size.normalsize) + every(10, 190, 20, 0.3) + every(2, 198, 2, 0.16), green, along=False))
hours = scale('Hours', 0.0, 16.0, straw_x, straw_y, 'none',
              ticks(0.0, 16.0, straw_x, straw_y, 1,
                    every(0, 12, 1, 0.35, True, 0.7, size.normalsize) + [(14.0, 0.35, '14', 0.7, size.normalsize), (16.0, 0.35, '16', 0.7, size.normalsize)]
                    + every(0.5, 11.5, 1, 0.2), ink)
              + ticks(0.0, 16.0, straw_x, straw_y, -1,
                      every(2, 24, 2, 0.35, True, 0.7, size.small, unit=0.5) + every(1, 23, 2, 0.2, unit=0.5), purple))


def background(c):
    corners = [cup(-1, 0), cup(1, 0), cup(1, 1), cup(-1, 1)]
    c.fill(curve(corners), [pyx.color.rgb(0.98, 0.96, 0.93)])
    c.fill(curve([cup(-1, 0), cup(1, 0), cup(1, 0.88), cup(-1, 0.88)]), [pyx.color.rgb(0.93, 0.84, 0.73)])
    for x, y, a in ((-0.35, 0.79, 12), (0.18, 0.81, -14), (-0.72, 0.80, -8), (0.05, 0.12, 20), (0.6, 0.15, -12)):  # ice
        px, py = cup(x, y)
        t = math.radians(a)
        ice = [(px + p * math.cos(t) - q * math.sin(t), py + p * math.sin(t) + q * math.cos(t)) for p, q in ((-0.7, -0.7), (0.7, -0.7), (0.7, 0.7), (-0.7, 0.7))]
        c.fill(curve(ice), [pyx.color.rgb(0.97, 0.93, 0.88)])
        c.stroke(curve(ice), [pyx.color.rgb(0.88, 0.80, 0.70)])
    # the straw sticks out of the cup
    x0, y0 = cup(-1, 0)
    x1, y1 = cup(1, 1)
    dx, dy = (x1 - x0) / math.hypot(x1 - x0, y1 - y0), (y1 - y0) / math.hypot(x1 - x0, y1 - y0)
    c.stroke(pyx.path.line(x0 + 0.46 * dx, y0 + 0.46 * dy, x1 + 3.24 * dx, y1 + 3.24 * dy), [pyx.color.rgb(0.80, 0.66, 0.52), pyx.style.linewidth(0.83)])
    c.stroke(pyx.path.line(x0 + 0.5 * dx, y0 + 0.5 * dy, x1 + 3.2 * dx, y1 + 3.2 * dy), [pyx.color.rgb(1.0, 0.99, 0.97), pyx.style.linewidth(0.75)])
    for i in range(9):  # stripes above the rim
        s = 0.35 + 0.33 * i
        c.stroke(pyx.path.line(x1 + s * dx - 0.36 * dy, y1 + s * dy + 0.36 * dx, x1 + (s + 0.15) * dx + 0.36 * dy, y1 + (s + 0.15) * dy - 0.36 * dx),
                 [pyx.color.rgb(0.90, 0.35, 0.30), pyx.style.linewidth(0.13)])
    c.stroke(pyx.path.line(x0 - 0.1, y0, -x0 + 0.1, y0), [ink, pyx.style.linewidth.THICK, pyx.style.linecap.round])
    c.stroke(pyx.path.line(-x1, y1, x1, y1), [ink, pyx.style.linewidth.THICK, pyx.style.linecap.round])


def foreground(c):
    write(c, -1.0, 18.6, 'Will It Keep You Up?', size.Huge, ink)
    write(c, -1.0, 17.5, 'Caffeine through the hours since you drank it', size.normalsize, ink)
    write(c, -1.0, 16.9, 'to what is still in your body', size.normalsize, ink)
    lean = math.degrees(math.atan2(cup(1, 1)[1], cup(1, 1)[0] - cup(1, 0)[0]))
    write(c, -7.6, 7.6, 'Caffeine you drank (mg)', size.large, brown, angle=-lean)
    write(c, 7.6, 7.6, 'Still in your body (mg)', size.large, green, angle=lean)
    first = pyx.text.halign.left
    for m, text in ((40.0, 'cola'), (65.0, 'espresso'), (95.0, 'coffee'), (170.0, 'big energy drink')):
        write(c, drunk_x(m) + 0.2, drunk_y(m), text, size.footnotesize, brown, first)
    tilt = math.degrees(math.atan2(straw_y(6.0) - straw_y(2.0), straw_x(6.0) - straw_x(2.0)))
    write(c, straw_x(3.0) - 1.05, straw_y(3.0) + 0.85, 'hours, most people', size.normalsize, ink, angle=tilt)
    write(c, straw_x(3.0) + 1.0, straw_y(3.0) - 0.85, 'hours, slow burners', size.normalsize, purple, angle=tilt)
    write(c, 0, -1.0, 'Two coffees (190 mg) at 3 in the afternoon: 48 mg are left at 11 at night.', size.normalsize, ink)
    write(c, 0, -1.6, 'Half is gone after about 4 hours, or 8 for slow burners. A rough guide only.', size.small, ink)


bedtime = {
    'block_type': 'type_9',
    'f1_params': drunk,
    'f2_params': hours,
    'f3_params': left,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[190.0, 8.0, 'x']],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_caffeine.pdf',
    'paper_width': 20.0,
    'paper_height': 23.0,
    'block_params': [bedtime],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
