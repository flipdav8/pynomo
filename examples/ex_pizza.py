"""
    ex_pizza.py

    Pizza value: what does the food cost, whatever the size of the pizza?

    price per 100 cm2 = price / (pi / 4 * diameter^2 / 100)

    A line from the price (lower crust) to the diameter (upper crust) crosses
    the cut through the middle at the price per 100 square centimetres. Lower,
    further to the left, is better. Use any currency.

    How it works:
        A chord of the unit circle from (-cos a, -sin a) to (cos b, sin b) meets
        the horizontal diameter at x = (1 - L) / (1 + L), L = tan(b/2) / tan(a/2).
        Here tan(a/2) stands for the price and tan(b/2) for the area.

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


WIDTHS = {' ': 0.333, "'": 0.278, '(': 0.389, ')': 0.389, ',': 0.278, '-': 0.333, '.': 0.278, '?': 0.472,
          'A': 0.667, 'B': 0.667, 'D': 0.722, 'M': 0.875, 'P': 0.639, 'S': 0.556, 'W': 0.944, 'a': 0.481,
          'b': 0.517, 'c': 0.444, 'd': 0.517, 'e': 0.444, 'f': 0.306, 'g': 0.5, 'h': 0.517, 'i': 0.239,
          'k': 0.489, 'l': 0.239, 'm': 0.794, 'n': 0.517, 'o': 0.5, 'p': 0.517, 'r': 0.342, 's': 0.383,
          't': 0.361, 'u': 0.517, 'v': 0.461, 'w': 0.683, 'x': 0.461, 'y': 0.461, 'z': 0.435}
# widths of the sans serif letters, in ems; digits have the default 0.5


def curve_text(c, text, degrees, radius, points, text_size, color):
    """writes text along a circle around (0, 0), centred at an angle"""
    em = points * 2.54 / 72.27
    top = math.sin(math.radians(degrees)) > 0
    forward = -1.0 if top else 1.0  # letters go clockwise at the top
    widths = [WIDTHS.get(s, 0.5) * em for s in text]
    t = math.radians(degrees) - forward * sum(widths) / 2.0 / radius
    base = radius - forward * -0.25 * em  # the base line is a little below the middle of the letters
    for s, w in zip(text, widths):
        t += forward * w / 2.0 / radius
        if s != ' ':
            c.text(base * math.cos(t), base * math.sin(t), r'\textsf{%s}' % s,
                   [center, text_size, pyx.trafo.rotate(math.degrees(t) + forward * 90.0), color])
        t += forward * w / 2.0 / radius


R = 8.0  # radius in cm
CRUST = 1.35
MIDDLE_PRICE = 14.0  # at the bottom
MIDDLE_AREA = 7.9  # at the top, in 100 cm2
MIDDLE_VALUE = MIDDLE_PRICE / MIDDLE_AREA
INCH = 2.54

brown = pyx.color.rgb(0.35, 0.17, 0.04)
red = pyx.color.rgb(0.70, 0.05, 0.05)


def area(d):
    return math.pi / 4.0 * d ** 2 / 100.0


def price_x(p):
    return -R * math.cos(2.0 * math.atan(p / MIDDLE_PRICE))


def price_y(p):
    return -R * math.sin(2.0 * math.atan(p / MIDDLE_PRICE))


def size_x(d):
    return R * math.cos(2.0 * math.atan(area(d) / MIDDLE_AREA))


def size_y(d):
    return R * math.sin(2.0 * math.atan(area(d) / MIDDLE_AREA))


def value_x(v):
    return R * (v - MIDDLE_VALUE) / (v + MIDDLE_VALUE)


def value_y(v):
    return 0.0


price = scale('Price', 4.0, 50.0, price_x, price_y, 'none',
              ticks(4.0, 50.0, price_x, price_y, -1,
                    every(4, 20, 1, 0.3, True, 0.68) + every(22, 30, 2, 0.3, True, 0.68)
                    + every(35, 50, 5, 0.3, True, 0.68) + every(4.5, 9.5, 1, 0.18) + every(21, 29, 2, 0.18), brown))
diameter = scale('Diameter (cm)', 18.0, 55.0, size_x, size_y, 'none',
                 ticks(18.0, 55.0, size_x, size_y, -1,
                       every(20, 50, 5, 0.32, True, 0.68, size.normalsize) + every(18, 55, 1, 0.18), brown)
                 + ticks(18.0, 55.0, size_x, size_y, 1,
                         every(8, 20, 2, 0.32, True, 0.65, size.small, INCH) + every(9, 21, 2, 0.32, unit=INCH), brown))
value = scale('Per 100 cm$^2$', 0.1, 30.0, value_x, value_y, 'none',
              ticks(0.25, 10.0, value_x, value_y, 1,
                    every(0.5, 0.5, 1, 0.35, True, 0.62) + every(1, 6, 1, 0.35, True, 0.62) + every(8, 10, 2, 0.35, True, 0.62)
                    + every(1.5, 2.5, 1, 0.35, True, 0.62) + every(0.3, 2.9, 0.1, 0.18) + every(3.2, 5.8, 0.2, 0.18)
                    + every(7, 9, 2, 0.35), red))


def background(c):
    path = pyx.path
    crust, cheese = pyx.color.rgb(0.91, 0.72, 0.43), pyx.color.rgb(1.0, 0.90, 0.58)
    salami, edge = pyx.color.rgb(0.93, 0.50, 0.38), pyx.color.rgb(0.80, 0.33, 0.24)
    basil = pyx.color.rgb(0.45, 0.65, 0.32)
    c.fill(path.circle(0, 0, R + CRUST), [crust])
    c.stroke(path.circle(0, 0, R + CRUST), [brown, pyx.style.linewidth.thick])
    c.fill(path.circle(0, 0, R), [cheese])
    c.stroke(path.circle(0, 0, R), [pyx.color.rgb(0.80, 0.33, 0.24), pyx.style.linewidth.THIck])
    for x, y in ((-5.2, 2.6), (-2.3, 4.0), (3.2, 4.6), (5.6, 2.2), (-5.4, -2.7), (-1.7, -5.3), (3.2, -5.0), (5.5, -2.3)):
        c.fill(path.circle(x, y, 0.85), [salami])
        c.stroke(path.circle(x, y, 0.85), [edge])
        for dx, dy in ((-0.3, 0.25), (0.35, 0.1), (-0.05, -0.4)):
            c.fill(path.circle(x + dx, y + dy, 0.08), [cheese])
    for x, y, turn in ((-3.8, 1.5, 30), (1.0, 5.2, 100), (4.1, -3.3, 60), (-3.8, -4.3, 140), (6.7, 0.9, 10), (-6.8, -0.9, 80)):
        t = math.radians(turn)
        leaf = [(0.55 * math.cos(a), 0.22 * math.sin(a)) for a in [math.radians(20 * i) for i in range(18)]]
        c.fill(curve([(x + p * math.cos(t) - q * math.sin(t), y + p * math.sin(t) + q * math.cos(t)) for p, q in leaf]), [basil])
    for turn in (45, 90, 135):  # the other cuts
        x, y = R * math.cos(math.radians(turn)), R * math.sin(math.radians(turn))
        c.stroke(path.line(-x, -y, x, y), [pyx.color.rgb(0.86, 0.70, 0.36)])


def foreground(c):
    write(c, 0, R + CRUST + 1.75, 'Pizza Economics', size.Huge, red)
    curve_text(c, 'Diameter (cm outside, inches inside)', 90, R + CRUST + 0.45, 12, size.large, brown)
    curve_text(c, 'Price of the pizza', 270, R + CRUST + 0.45, 12, size.large, brown)
    write(c, 0, 1.3, 'Price per 100 cm$^2$', size.large, red)
    write(c, 0, -0.6, 'better value to the left', size.small, brown)
    write(c, 0, -R - CRUST - 1.3, 'One 45 cm pizza is bigger than two of 30 cm.', size.normalsize, brown)


slice_price = {
    'block_type': 'type_9',
    'f1_params': price,
    'f2_params': value,
    'f3_params': diameter,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[12.0, 'x', 30.0]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_pizza.pdf',
    'paper_width': 16.0,
    'paper_height': 16.0,
    'block_params': [slice_price],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Blue', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
