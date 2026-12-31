"""
    ex_blood_alcohol.py

    The Drunk-o-gram: estimated blood alcohol in a beer goblet.

    Widmark's formula:
        blood alcohol (%) = 100 * alcohol (g) / (r * body weight (g))
        r = 0.68 for men and 0.55 for women, one drink = 14 g of alcohol
    The body removes about 0.015 % per hour. The scale below the surface of the
    beer shows how long that takes, counted from the first drink.

    A line from the drinks (bottom of the glass) to the body weight (top of the
    foam) crosses the surface of the beer at the blood alcohol.

    For fun only. Real values differ a lot between people. Never use this to
    decide whether you can drive.

    How it works:
        A chord of the unit circle from (-cos a, -sin a) to (cos b, sin b) meets
        the horizontal diameter at x = (1 - L) / (1 + L), L = tan(b/2) / tan(a/2).
        Here tan(a/2) stands for the drinks and tan(b/2) for r * weight.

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


R = 8.0  # radius of the goblet in cm
MEN, WOMEN = 0.68, 0.55  # r of Widmark
GRAMS = 14.0  # of alcohol in a drink; a British unit has 8
SOBERING = 0.015  # per cent per hour
MIDDLE_DRINKS = 3.6  # at the bottom of the glass
MIDDLE_WEIGHT = 47.7  # r * weight in kg at the top of the foam
MIDDLE_ALCOHOL = GRAMS * MIDDLE_DRINKS / MIDDLE_WEIGHT / 10.0  # at the centre, in per cent

brown = pyx.color.rgb(0.36, 0.20, 0.05)
blue = pyx.color.rgb(0.10, 0.25, 0.55)
plum = pyx.color.rgb(0.60, 0.08, 0.38)
red = pyx.color.rgb(0.75, 0.07, 0.09)


def drinks_x(d):
    return -R * math.cos(2.0 * math.atan(d / MIDDLE_DRINKS))


def drinks_y(d):
    return -R * math.sin(2.0 * math.atan(d / MIDDLE_DRINKS))


def alcohol_x(a):
    return R * (a - MIDDLE_ALCOHOL) / (a + MIDDLE_ALCOHOL)


def alcohol_y(a):
    return 0.0


def body(r):
    """the points of the body weights for men or women"""
    return (lambda w: R * math.cos(2.0 * math.atan(r * w / MIDDLE_WEIGHT)),
            lambda w: R * math.sin(2.0 * math.atan(r * w / MIDDLE_WEIGHT)))


def drinks(parts=()):
    return scale('Drinks', 1.0, 15.0, drinks_x, drinks_y, 'drinks', parts)


def alcohol(title, tag, parts=()):
    # index lines may cross beyond the part that is drawn
    return scale(title, 0.003, 1.2, alcohol_x, alcohol_y, tag, parts)


units = 8.0 / GRAMS
drinks_parts = (
    ticks(1.0, 15.0, drinks_x, drinks_y, -1,
          every(1, 10, 1, 0.4, True, 0.75, size.normalsize) + every(12, 14, 2, 0.4, True, 0.75, size.normalsize)
          + every(1.5, 5.5, 1, 0.22) + every(11, 15, 2, 0.4), brown)
    + ticks(1.0, 15.0, drinks_x, drinks_y, 1,
            every(2, 10, 1, 0.25, True, 0.5, size.footnotesize, units)
            + every(12, 20, 2, 0.25, True, 0.5, size.footnotesize, units) + every(25, 25, 1, 0.25, True, 0.5, size.footnotesize, units),
            brown))

hundredths = [(a / 100.0, 0.35, '%.2f' % (a / 100.0), 0.62, size.footnotesize) for a in (2, 5, 8, 10, 15, 20, 30, 40, 50)]
alcohol_parts = (
    ticks(0.01, 0.5, alcohol_x, alcohol_y, 1,
          hundredths + every(0.01, 0.1, 0.01, 0.22) + every(0.12, 0.2, 0.02, 0.22) + every(0.25, 0.45, 0.1, 0.22)
          + every(0.015, 0.075, 0.01, 0.12), red)
    + ticks(0.01, 0.5, alcohol_x, alcohol_y, -1,
            [(h * SOBERING, 0.3, '%d' % h, 0.55, size.footnotesize) for h in (1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 24, 32)]
            + every(7, 31, 2, 0.15, unit=SOBERING), brown))

men_x, men_y = body(MEN)
men = scale('Men, kg', 45.0, 150.0, men_x, men_y, 'none',
            ticks(45.0, 150.0, men_x, men_y, -1,
                  every(50, 100, 10, 0.4, True, 0.72) + every(120, 140, 20, 0.4, True, 0.72)
                  + every(110, 150, 20, 0.3) + every(45, 95, 10, 0.22), blue))
women_x, women_y = body(WOMEN)
women = scale('Women, kg', 40.0, 150.0, women_x, women_y, 'none',
              ticks(40.0, 150.0, women_x, women_y, 1,
                    every(40, 100, 10, 0.4, True, 0.72) + every(120, 140, 20, 0.4, True, 0.72)
                    + every(110, 150, 20, 0.3) + every(45, 95, 10, 0.22), plum))


def background(c):
    path = pyx.path
    beer, foam = pyx.color.rgb(0.99, 0.84, 0.45), pyx.color.rgb(1.0, 0.975, 0.91)
    glass = pyx.color.gray(0.55)
    half = [(R * math.cos(math.radians(3 * i)), R * math.sin(math.radians(3 * i))) for i in range(61)]
    c.fill(curve(half), [foam])
    c.fill(curve([(x, -y) for x, y in half]), [beer])
    for x, y, r in ((-5.4, 2.6, 0.5), (-4.3, 3.9, 0.33), (5.2, 2.9, 0.45), (4.2, 4.2, 0.3), (6.3, 1.7, 0.3), (-6.4, 1.6, 0.28),
                    (-3.0, 1.9, 0.25), (3.3, 2.0, 0.28), (0.9, 5.0, 0.3), (-1.1, 5.3, 0.22)):
        c.stroke(path.circle(x, y, r), [pyx.color.gray(0.8)])
    for i in range(16):  # bubbles on their way up
        c.stroke(path.circle(0.45 * math.sin(2.1 * i), -6.2 + 0.31 * i, 0.05 + 0.006 * i), [pyx.color.rgb(0.85, 0.62, 0.2)])
    # stem and foot
    stem = [(-1.0, -R + 0.08), (-0.55, -R - 0.35), (-0.4, -R - 1.2), (-0.4, -R - 3.6), (-1.0, -R - 4.3), (-3.6, -R - 4.8), (-3.8, -R - 5.1)]
    c.fill(curve(stem + [(-x, y) for x, y in stem[::-1]]), [pyx.color.gray(0.93)])
    c.stroke(curve(stem + [(-x, y) for x, y in stem[::-1]]), [glass, pyx.style.linewidth.thick])
    c.stroke(path.circle(0, 0, R), [glass])


def foreground(c):
    # a title that has had a few
    x = -5.2
    for i, s in enumerate('The Drunk-o-gram'):
        w = WIDTHS.get(s, 0.5) * 0.9 + 0.06
        if s != ' ':
            lean, y = 16.0 * math.sin(1.9 * i), 11.3 + 0.28 * math.sin(1.3 * i)
            write(c, x + w / 2 + 0.09, y - 0.07, s, size.Huge, pyx.color.gray(0.78), angle=lean)
            write(c, x + w / 2, y, s, size.Huge, brown, angle=lean)
        x += w * 1.25
    curve_text(c, 'Men, body weight (kg)', 90, R + 1.35, 12, size.large, blue)
    curve_text(c, 'Women, body weight (kg)', 90, R - 1.4, 12, size.large, plum)
    curve_text(c, 'Drinks of 14 g alcohol', 222, R + 1.4, 12, size.large, brown)
    curve_text(c, 'British units (8 g)', 222, R - 1.1, 10, size.normalsize, brown)
    write(c, 0, 1.45, r'Blood alcohol (\%)', size.large, red)
    write(c, 0, -1.1, 'Hours until it is gone, from the first drink', size.small, brown)
    write(c, 0, -R - 5.7, 'Just for fun. Never use it to decide whether you can drive.', size.normalsize, red)
    write(c, 0, -R - 6.25, 'Four drinks: about 0.10 for a man of 80 kg, 0.17 for a woman of 60 kg', size.small, brown)


first_reading = {
    'block_type': 'type_9',
    'f1_params': drinks(drinks_parts),
    'f2_params': alcohol(r'Men, alcohol \%', 'men', alcohol_parts),
    'f3_params': men,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[4.0, 'x', 80.0]],
}

second_reading = {
    'block_type': 'type_9',
    'f1_params': drinks(),
    'f2_params': alcohol(r'Women, alcohol \%', 'women'),
    'f3_params': women,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [['x', 'x', 60.0]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_blood_alcohol.pdf',
    'paper_width': 16.0,
    'paper_height': 16.0,
    'block_params': [first_reading, second_reading],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
