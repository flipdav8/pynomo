"""
    ex_witch_hat.py

    The angles of a triangle on the witch of Agnesi.

    A + B + C = 180 degrees

    The witch of Agnesi is a famous curve, x = cot(A), y = sin(A)^2. Any straight
    line that crosses it three times does so at the three angles of a triangle. Here the curve is
    the edge of a witch's hat.

    How it works:
        With y = 1 / (1 + x^2), the x of three points on a line always satisfy
        x1 x2 + x2 x3 + x3 x1 = 1, and so do the cotangents of three angles that
        add up to 180 degrees.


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


ACROSS, UP = 2.35, 12.0  # cm

ink = pyx.color.rgb(0.20, 0.10, 0.32)
orange = pyx.color.rgb(0.78, 0.32, 0.0)


def hat_x(angle):
    return ACROSS / math.tan(math.radians(angle))


def hat_y(angle):
    return UP * math.sin(math.radians(angle)) ** 2


marks = (every(10, 160, 10, 0.42, True, 0.85, size.large) + every(15, 155, 10, 0.32, True, 0.7, size.footnotesize)
         + every(10, 160, 1, 0.18))
largest = scale('Largest angle', 60.0, 160.0, hat_x, hat_y, 'none', ticks(10.0, 160.0, hat_x, hat_y, -1, marks, ink))
middle_one = scale('Second angle', 10.0, 90.0, hat_x, hat_y)
smallest = scale('Third angle', 10.0, 60.0, hat_x, hat_y)


def background(c):
    hat = [(hat_x(a), hat_y(a)) for a in range(9, 170)]
    left, right = hat[-1][0], hat[0][0]
    c.fill(pyx.path.circle(-9.2, 11.0, 1.7), [pyx.color.rgb(1.0, 0.90, 0.55)])  # the moon
    c.fill(pyx.path.circle(-8.5, 11.4, 1.45), [pyx.color.rgb.white])
    c.fill(curve([(left, 0.0)] + hat[::-1] + [(right, 0.0)]), [pyx.color.rgb(0.87, 0.81, 0.95)])
    band = [(hat_x(a), hat_y(a)) for a in range(28, 38)]
    low, high = band[0], band[-1]
    c.fill(curve([(-low[0], low[1])] + [(-x, y) for x, y in band] + [(x, y) for x, y in band[::-1]]), [pyx.color.rgb(1.0, 0.78, 0.45)])
    y = 0.5 * (low[1] + high[1])
    c.stroke(pyx.path.rect(-0.9, y - 0.62, 1.8, 1.24), [pyx.color.rgb(0.80, 0.60, 0.10), pyx.style.linewidth(0.16)])  # a buckle
    # the brim
    brim = [(0.5 * (left + right) + 0.5 * (right - left + 1.0) * math.cos(math.radians(3 * i)), -0.35 + 0.6 * math.sin(math.radians(3 * i)))
            for i in range(120)]
    c.fill(curve(brim), [pyx.color.rgb(0.80, 0.72, 0.91)])


def foreground(c):
    left = pyx.text.halign.left
    write(c, 4.2, 11.4, "The Witch's Hat", size.Huge, ink, left)
    write(c, 4.2, 10.3, 'Any line that crosses the hat three times', size.normalsize, ink, left)
    write(c, 4.2, 9.7, 'meets the three angles of a triangle.', size.normalsize, ink, left)
    write(c, 4.2, 9.1, 'They always add up to 180 degrees.', size.normalsize, ink, left)
    write(c, 1.2, -1.7, 'Angles of 20 and 45 degrees leave 115 for the third.', size.normalsize, ink)
    write(c, 1.2, -2.3, 'The curve is called the witch of Agnesi.', size.normalsize, ink)


triangle = {
    'block_type': 'type_9',
    'f1_params': largest,
    'f2_params': middle_one,
    'f3_params': smallest,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [['x', 45.0, 20.0]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_witch_hat.pdf',
    'paper_width': 28.0,
    'paper_height': 17.0,
    'block_params': [triangle],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
