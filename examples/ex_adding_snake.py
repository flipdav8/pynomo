"""
    ex_adding_snake.py

    The adding snake: a sum on a single curve.

    a + b = c

    A line through a and b on the front of the snake crosses its back at the
    sum. Read it the other way round to subtract. For a + a the line only touches the
    front.

    How it works:
        The snake is a cubic curve. Three points of y = x^3 are on a line when
        their x add up to zero, so the numbers on the back are the negative ones,
        written without their sign. The curve is then stretched and turned so that it is easy to read,
        which keeps straight lines straight.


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


SQUEEZE, SHEAR = 0.03, 180.0  # these give the snake its shape
ACROSS, UP = 0.92, 0.0050  # cm

ink = pyx.color.rgb(0.10, 0.20, 0.08)
green = pyx.color.rgb(0.0, 0.36, 0.12)
purple = pyx.color.rgb(0.48, 0.08, 0.42)


def snake_x(u):
    return ACROSS * u / (1.0 - SQUEEZE * u)


def snake_y(u):
    return UP * (u ** 3 - SHEAR * u) / (1.0 - SQUEEZE * u)


def sum_x(s):
    return snake_x(-s)


def sum_y(s):
    return snake_y(-s)


front_parts = ticks(0.0, 10.0, snake_x, snake_y, 1,
                    every(1, 10, 1, 0.42, True, 0.85, size.large) + every(0.5, 9.5, 1, 0.3) + every(0.1, 9.9, 0.1, 0.17), green)
first = scale('First number', 0.0, 10.0, snake_x, snake_y, 'none', front_parts)
second = scale('Second number', 0.0, 10.0, snake_x, snake_y)
total = scale('Sum', 0.0, 20.0, sum_x, sum_y, 'none',
              ticks(0.0, 20.0, sum_x, sum_y, -1,
                    every(1, 20, 1, 0.42, True, 0.85, size.large) + every(0.5, 19.5, 1, 0.3) + every(0.1, 19.9, 0.1, 0.17), purple))


def body(first, last, widths, side):
    """points beside the snake; widths: (value, half width in cm)"""
    points = []
    for i in range(121):
        u = first + (last - first) * i / 120.0
        for (a, wa), (b, wb) in zip(widths, widths[1:]):
            if a <= u <= b:
                w = wa + (wb - wa) * (u - a) / (b - a)
        dx, dy = snake_x(u + 1e-4) - snake_x(u - 1e-4), snake_y(u + 1e-4) - snake_y(u - 1e-4)
        d = math.hypot(dx, dy)
        points.append((snake_x(u) - side * w * dy / d, snake_y(u) + side * w * dx / d))
    return points


def background(c):
    skin, edge = pyx.color.rgb(0.80, 0.92, 0.62), pyx.color.rgb(0.36, 0.60, 0.22)
    x, y = snake_x(10.9), snake_y(10.9)
    # the tongue
    for s in (1, -1):
        c.stroke(pyx.path.path(pyx.path.moveto(x + 1.0, y), pyx.path.lineto(x + 2.4, y + 0.1), pyx.path.lineto(x + 3.0, y + 0.1 + 0.35 * s)),
                 [pyx.color.rgb(0.85, 0.12, 0.20), pyx.style.linewidth.THICK])
    widths = [(-21.5, 0.02), (-19.0, 0.45), (-12.0, 0.62), (9.9, 0.62), (10.6, 0.75), (11.5, 0.7)]
    outline = body(-21.5, 11.0, widths, 1) + body(-21.5, 11.0, widths, -1)[::-1]
    c.stroke(curve(outline), [edge, pyx.style.linewidth.THIck])
    head = [(x + 0.25 + 1.55 * math.cos(math.radians(3 * i)), y + 1.0 * math.sin(math.radians(3 * i))) for i in range(120)]
    c.fill(curve(head), [skin])
    c.stroke(curve(head), [edge, pyx.style.linewidth.THIck])
    c.fill(curve(outline), [skin])
    # an eye
    c.fill(pyx.path.circle(x + 0.55, y + 0.42, 0.3), [pyx.color.rgb.white])
    c.stroke(pyx.path.circle(x + 0.55, y + 0.42, 0.3), [edge])
    c.fill(pyx.path.circle(x + 0.64, y + 0.42, 0.15), [ink])


def foreground(c):
    left = pyx.text.halign.left
    write(c, 5.0, 8.0, 'The Adding Snake', size.Huge, ink)
    write(c, 5.0, 6.9, 'Join two numbers on its front. The line crosses the back at their sum.', size.normalsize, ink)
    write(c, 5.0, 6.3, 'Subtract: join the big number on the back to the small one on the front.', size.normalsize, ink)
    write(c, snake_x(-14.5) - 1.9, snake_y(-14.5), 'sum', size.Large, purple, angle=74.0)
    write(c, snake_x(4.5) - 0.9, snake_y(4.5) - 1.3, 'numbers to add', size.Large, green, angle=-38.0)
    write(c, 5.0, -9.6, '4 + 8 = 12', size.normalsize, ink)
    write(c, 5.0, -10.2, 'The snake is the curve of the cubes, bent a little to fit the page.', size.normalsize, ink)


adding = {
    'block_type': 'type_9',
    'f1_params': first,
    'f2_params': total,
    'f3_params': second,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[4.0, 'x', 8.0]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_adding_snake.pdf',
    'paper_width': 26.0,
    'paper_height': 22.0,
    'block_params': [adding],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
