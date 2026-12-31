"""
    ex_times_table.py

    The times table parabola: a poster to play with. The answer to a * b is where
    a straight line from a on the left arm to b on the right arm crosses the middle.

    The shape is the equation: the arms are y = x^2, and the line through
    (-a, a^2) and (b, b^2) meets x = 0 at y = a * b.

    Lines between whole numbers from 2 up cross the middle at every number
    that is a product, and never at a prime. That is the sieve of Yuri Matiyasevich
    and Boris Stechkin.

    To build it, print it at A2 size on board, put pegs in the white holes and
    stretch an elastic between them. Set draw_isopleths to False to print it without the
    example line.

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


LAST = 12  # the largest number on the arms
ACROSS, UP = 1.5, 0.335  # cm for one on the arms and for one on the middle scale

ink = pyx.color.rgb(0.10, 0.14, 0.25)
blue = pyx.color.rgb(0.08, 0.33, 0.62)
red = pyx.color.rgb(0.80, 0.08, 0.12)
grey = pyx.color.gray(0.55)
white = pyx.color.rgb.white


def left_x(a):
    return -ACROSS * a


def right_x(b):
    return ACROSS * b


def arm_y(n):
    return UP * n ** 2


def product_y(p):
    return UP * p


def is_prime(n):
    return n > 1 and all([n % i for i in range(2, int(math.sqrt(n)) + 1)])


products = []
for a in range(2, LAST + 1):
    for b in range(a, LAST + 1):
        products.append(a * b)

arm_marks = every(1, LAST, 1, 0.01) + every(0.5, LAST - 0.5, 1, 0.45) + every(0.1, LAST - 0.1, 0.1, 0.22)
left = scale('Left number', 0.0, float(LAST), left_x, arm_y, 'none',
             ticks(0.0, float(LAST), left_x, arm_y, 1, arm_marks, blue))
right = scale('Right number', 0.0, float(LAST), right_x, arm_y, 'none',
              ticks(0.0, float(LAST), right_x, arm_y, -1, arm_marks, blue))

numbers = range(1, LAST ** 2 + 1)
answers = scale('Left times right', 0.0, float(LAST ** 2), lambda p: 0.0, product_y, 'none',
                ticks(0.0, float(LAST ** 2), lambda p: 0.0, product_y, -1,
                      [(float(n), 0.3, '%d' % n, 0.68, size.large) for n in numbers if n in products], ink, along=False)
                + ticks(0.0, float(LAST ** 2), lambda p: 0.0, product_y, -1,
                        [(float(n), 0.15, '%d' % n, 0.5, size.scriptsize) for n in numbers
                         if n not in products and not is_prime(n)], grey, along=False)
                + ticks(0.0, float(LAST ** 2), lambda p: 0.0, product_y, 1,
                        [(float(n), 0.3, '%d' % n, 0.68, size.large) for n in numbers if is_prime(n)], red, along=False))


def big(c, x, y, text, factor, color=ink, align=center):
    """text larger than the sizes of LaTeX"""
    c.text(x, y, r'\textsf{%s}' % text, [middle, align, size.normalsize, pyx.trafo.scale(factor, factor), color])


def background(c):
    c.stroke(pyx.path.rect(-20.3, -4.8, 40.6, 58.0), [pyx.color.gray(0.8)])  # edge of the poster
    for a in range(2, LAST + 1):
        color = pyx.color.hsb((a - 2) / 11.5, 0.6, 0.92)
        for b in range(2, LAST + 1):
            c.stroke(pyx.path.line(left_x(a), arm_y(a), right_x(b), arm_y(b)), [color, pyx.style.linewidth.normal])
    c.fill(pyx.path.rect(-1.05, 0.4, 2.1, UP * LAST ** 2 + 0.2), [white, pyx.color.transparency(0.15)])


def foreground(c):
    circle = pyx.path.circle
    for x_of, side in ((left_x, -1.0), (right_x, 1.0)):
        for n in range(1, LAST + 1):
            x, y = x_of(n), arm_y(n)
            slope = 2.0 * UP * n / ACROSS
            across, down = slope / math.hypot(1.0, slope), -1.0 / math.hypot(1.0, slope)
            if n > 1:
                c.fill(circle(x, y, 0.42), [blue])
                c.fill(circle(x, y, 0.2), [white])
                big(c, x + side * 1.2 * across, y + 1.2 * down, '%d' % n, 3.0, blue)
            else:
                big(c, x + side * 0.75 * across, y + 0.75 * down, '1', 1.6, blue)
    big(c, 0, 51.3, 'The Times Table Parabola', 5.2)
    big(c, 0, 49.6, 'multiply with a piece of string', 2.4, blue)

    align = pyx.text.halign.left
    x = -19.4
    big(c, x, 12.2, 'How to play', 2.6, ink, align)
    for i, line in enumerate(['Hook the string on a number', 'on the left arm.', 'Pull it straight to a number', 'on the right arm.',
                              'It crosses the middle at', 'left times right.', '', r'7 on the left, 8 on the right:', r'$7 \times 8 = 56$']):
        big(c, x, 10.9 - 0.85 * i, line, 1.55, ink, align)
    x = 11.0
    big(c, x, 12.2, 'Things to find', 2.6, ink, align)
    for i, line in enumerate(['Level strings make squares.', '', 'Divide: go from 8 through 56.', 'You end at 7.', '',
                              'Parallel strings have the same', 'difference between their ends.', '',
                              'No string from peg to peg', 'ever hits a red number.', 'Those are the primes.']):
        big(c, x, 10.9 - 0.85 * i, line, 1.55, red if i > 7 else ink, align)
    big(c, 0, -1.3, r'$y = x^2$', 2.6, blue)
    big(c, 0, -2.7, r'The string from $(-a,\ a^2)$ to $(b,\ b^2)$ crosses the middle at $a \times b$.', 1.55)
    big(c, 0, -3.8, 'Prime sieve by Yuri Matiyasevich and Boris Stechkin', 1.1, grey)


times = {
    'block_type': 'type_9',
    'f1_params': left,
    'f2_params': answers,
    'f3_params': right,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[7.0, 'x', 8.0]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_times_table.pdf',
    'paper_width': 36.0,
    'paper_height': 48.24,
    'block_params': [times],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
