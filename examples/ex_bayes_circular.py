"""
    ex_bayes_circular.py

    Circular nomogram of Bayes' theorem: posttest probability of a disease from
    the pretest probability and the sensitivity and specificity of a test.

    After the "Posttest Probability Predictor" of J. Marasco, R. Doerfler and
    L. Roschier, "Doc, What Are My Chances?", The UMAP Journal 32 (2011).

    How to read it:
        1. A line from the sensitivity to the specificity of the same colour
           crosses the middle scale at the likelihood ratio (LR).
        2. A line from the pretest probability through that likelihood ratio
           ends at the posttest probability.
    Blue is for a positive test result, red for a negative one.

    How it works:
        A chord of the unit circle from (-cos a, -sin a) to (cos b, sin b) meets
        the horizontal diameter at x = (1 - L) / (1 + L), L = tan(b/2) / tan(a/2).
        With tan(a/2) = pretest odds and tan(b/2) = posttest odds, L is the
        likelihood ratio. Flattening the circle to an ellipse does not move the
        crossing, so the same middle scale also serves
            LR+ = sensitivity / (1 - specificity)
            LR- = (1 - sensitivity) / specificity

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

R = 10.0  # radius of the circle in cm
FLAT = 0.675  # height of the ellipse compared to the circle

black = pyx.color.rgb.black
blue = pyx.color.rgb(0.13, 0.13, 0.55)
red = pyx.color.rgb(0.76, 0.07, 0.09)
unseen = pyx.color.transparency(1)  # titles only name the values in the web app; finish() draws the visible ones

size = pyx.text.size
middle = pyx.text.valign.middle
center = pyx.text.halign.center


# ---------- ticks and labels ----------
def mark(length, label='', distance=0.0, text_size=size.normalsize):
    """one tick, with a label that is centred at a distance from the scale"""
    return [label, {'manual_relative_line': [(0.0, length)],
                    'manual_relative_text_pos': (0.0, distance),
                    'manual_text_align': [middle, center, text_size]}]


def percent_marks(first, last):
    marks = {}
    for p in range(first, last + 1):
        if p % 10 == 0:
            label = '' if p in (0, 50, 100) else r'%d\%%' % p
            marks[p] = mark(0.63, label, 0.95)
        elif p % 5 == 0:
            marks[p] = mark(0.42, r'%d\%%' % p, 0.82)
        else:
            marks[p] = mark(0.2)
    return marks


ODDS = [(5, 4), (3, 2), (2, 1), (5, 2), (3, 1), (4, 1), (5, 1)]


def odds_marks(sign):
    """odds for (sign 1) or against (sign -1) at the probability they stand for"""
    marks = {}
    for a, b in ODDS:
        p = 100.0 * a / (a + b) if sign > 0 else 100.0 * b / (a + b)
        marks[p] = mark(0.3, '%d:%d' % (a, b) if a / b < 4 else '', 0.55, size.footnotesize)
    return marks


def decimal_marks(first, last):
    """0.00 to 1.00, given in hundredths"""
    marks = {}
    for i in range(first, last + 1):
        if i % 10 == 0:
            label = '%d' % (i / 100) if i in (0, 100) else '%.1f' % (i / 100.0)
            marks[i / 100.0] = mark(0.42, label, 0.68, size.small)
        elif i % 5 == 0:
            marks[i / 100.0] = mark(0.24)
        else:
            marks[i / 100.0] = mark(0.13)
    return marks


def ratio_marks(labels, long, short):
    """critical ratio r = (1 - u) / u at the sensitivity or specificity u"""
    marks = {}
    for r in short:
        marks[1.0 / (1.0 + r)] = mark(0.22)
    for r in long:
        marks[1.0 / (1.0 + r)] = mark(0.4)
    for r in labels:
        marks[1.0 / (1.0 + r)] = mark(0.42, '%g' % r, 0.66, size.footnotesize)
    return marks


# r is large near the middle of the upper scales and at the rim of the lower ones
upper_ratios = ratio_marks([0.5, 1, 2, 3, 4, 5, 10, 50], [1.5, 2.5],
                           [i / 10.0 for i in range(1, 31)] + [3.5, 4.5, 6, 7, 8, 9, 15, 20, 30, 40])
lower_ratios = ratio_marks([0.5, 1, 1.5], [2],
                           [i / 10.0 for i in range(1, 31)])

lr_plus_marks = {}
for i in range(11, 50):
    lr_plus_marks[i / 10.0] = mark(0.24 if i % 5 == 0 else 0.13)
for i in range(11, 20):
    lr_plus_marks[i / 2.0] = mark(0.3)
for i in range(5, 21):
    lr_plus_marks[float(i)] = mark(0.55)
for x in [1.5, 2, 3, 4, 5, 6, 7, 8, 10, 20]:
    lr_plus_marks[float(x)] = mark(0.55, '%g' % x, 0.8, size.footnotesize)

lr_minus_marks = {}
for i in range(5, 100):
    if i % 10 == 0:
        lr_minus_marks[i / 100.0] = mark(0.55, '%.1f' % (i / 100.0), 0.8, size.footnotesize)
    else:
        lr_minus_marks[i / 100.0] = mark(0.26 if i % 5 == 0 else 0.13)


def part(u_min, u_max, side, turn, color, marks, width=pyx.style.linewidth.thick):
    """a piece of a scale; turn makes the labels run along the curve"""
    return {'u_min': u_min, 'u_max': u_max, 'scale_type': 'manual line', 'tick_side': side,
            'extra_angle': turn, 'manual_axis_data': marks, 'axis_color': color, 'text_color': color,
            'linewidth_main': width}


def scale(title, u_min, u_max, f, g, h, tag='none', parts=()):
    """a scale: its points as f/h and g/h, and the pieces that are drawn"""
    return {'title': title, 'u_min': u_min, 'u_max': u_max, 'f': f, 'g': g, 'h': h, 'tag': tag,
            'scale_type': 'manual point', 'manual_axis_data': {}, 'grid': False,
            'title_draw_center': True, 'title_color': unseen, 'extra_params': list(parts)}


# ---------- outer circle: probabilities in per cent ----------
def prob_f(p):
    return 1.0 - 2.0 * p / 100.0


def prob_g(p):
    return 2.0 * p / 100.0 * (1.0 - p / 100.0)


def prob_h(p):
    return (p / 100.0) ** 2 + (1.0 - p / 100.0) ** 2


def pretest(parts=()):
    return scale('Pretest (\\%)', 0.0, 100.0,
                 lambda p: -prob_f(p), lambda p: -prob_g(p), prob_h, 'pretest', parts)


def posttest(title, parts=()):
    return scale(title, 0.0, 100.0, prob_f, prob_g, prob_h, 'none', parts)


pretest_parts = [part(0.0, 100.0, 'left', -90.0, black, percent_marks(0, 49)),
                 part(0.0, 100.0, 'left', 90.0, black, percent_marks(51, 100)),
                 part(0.0, 100.0, 'right', -90.0, black, odds_marks(-1)),
                 part(0.0, 100.0, 'right', 90.0, black, odds_marks(1))]
posttest_parts = [part(0.0, 100.0, 'right', -90.0, black, percent_marks(1, 49)),
                  part(0.0, 100.0, 'right', 90.0, black, percent_marks(51, 99)),
                  part(0.0, 100.0, 'left', -90.0, black, odds_marks(-1)),
                  part(0.0, 100.0, 'left', 90.0, black, odds_marks(1))]


# ---------- middle: likelihood ratio ----------
def ratio(title, u_min, u_max, tag, parts=()):
    s = scale(title, u_min, u_max,
              lambda x: 1.0 - x, lambda x: 0.0, lambda x: 1.0 + x, tag, parts)
    s['title_draw_center'] = False
    return s


# drawn from 1/20 to 20, but index lines may cross it anywhere up to the circle
ratio_parts = [part(1.0, 20.0, 'right', 0.0, blue, lr_plus_marks),
               part(0.05, 1.0, 'right', 0.0, red, lr_minus_marks)]


# ---------- ellipse: sensitivity and specificity ----------
def quarter(title, w, side_x, side_y, turn, color, ratios, first, last):
    """w(u) = 1 in the middle of the drawing and 0 at the rim"""
    outside, inside = ('left', 'right') if side_x < 0 else ('right', 'left')
    return scale(title, 0.0, 1.0,
                 lambda u: side_x * (1.0 - w(u) ** 2),
                 lambda u: side_y * FLAT * 2.0 * w(u),
                 lambda u: 1.0 + w(u) ** 2, 'none',
                 [part(0.0, 1.0, inside, turn, color, decimal_marks(first, last)),
                  part(0.0, 1.0, outside, turn, color, ratios)])


specificity_plus = quarter('Specificity $+$', lambda u: 1.0 - u, -1, 1, 90.0, blue, upper_ratios, 1, 100)
sensitivity_plus = quarter('Sensitivity $+$', lambda u: u, 1, -1, 90.0, blue, lower_ratios, 1, 99)
sensitivity_minus = quarter('Sensitivity $-$', lambda u: 1.0 - u, 1, 1, -90.0, red, upper_ratios, 1, 100)
specificity_minus = quarter('Specificity $-$', lambda u: u, -1, -1, -90.0, red, lower_ratios, 1, 99)


# ---------- texts along the curves, and the table ----------
WIDTHS = {' ': 0.333, 'A': 0.667, 'F': 0.569, 'L': 0.542, 'O': 0.736, 'P': 0.639, 'R': 0.646, 'S': 0.556,
          'T': 0.681, 'a': 0.481, 'b': 0.517, 'c': 0.444, 'd': 0.517, 'e': 0.444, 'f': 0.306, 'g': 0.5,
          'i': 0.239, 'l': 0.239, 'n': 0.517, 'o': 0.5, 'p': 0.517, 'r': 0.342, 's': 0.383, 't': 0.361, 'v': 0.461,
          'y': 0.461, '+': 0.778, '-': 0.778}  # of the sans serif letters, in ems


def curve_text(c, text, degrees, flat, offset, points, text_size, color):
    """writes text along the circle (flat = 1) or the ellipse, centred at an angle"""

    def place(t):
        nx, ny = flat * math.cos(t), math.sin(t)
        n = math.hypot(nx, ny)
        return (R + R * math.cos(t) + offset * nx / n, R + R * flat * math.sin(t) + offset * ny / n,
                math.degrees(math.atan2(ny, nx)))

    def step(t, distance):
        x0, y0, a0 = place(t)
        x1, y1, a1 = place(t + 0.001)
        return t + forward * 0.001 * distance / math.hypot(x1 - x0, y1 - y0)

    em = points * 2.54 / 72.27
    top = degrees < 180
    forward = -1 if top else 1  # letters go clockwise at the top
    widths = [WIDTHS[s] * em for s in text]
    t = math.radians(degrees)
    for i in range(20):
        t = step(t, -sum(widths) / 40.0)
    for s, w in zip(text, widths):
        t = step(t, w / 2)
        x, y, normal = place(t)
        angle = normal - 90.0 if top else normal + 90.0
        # the base line is a little below the middle of the letters
        x += 0.25 * em * math.sin(math.radians(angle))
        y -= 0.25 * em * math.cos(math.radians(angle))
        if s != ' ':
            c.text(x, y, '$%s$' % s if s in '+-' else r'\textsf{%s}' % s,
                   [center, text_size, pyx.trafo.rotate(angle), color])
        t = step(t, w / 2)


def finish(c):
    line = pyx.path.line
    normal = pyx.style.linewidth.normal

    def text(x, y, s, text_size=size.normalsize, color=black):
        c.text(R + x, R + y, s, [middle, center, text_size, color])

    # the middle of the curved scales, at the top and at the bottom
    for s in (1, -1):
        c.stroke(line(R, R + s * (R - 0.63), R, R + s * (R + 0.63)), [normal, black])
        text(0, s * (R + 0.95), r'50\%')
        text(0, s * (R - 0.88), 'Even', size.footnotesize)
        y = s * R * FLAT
        c.stroke(line(R, R + y - s * 0.42, R, R + y), [normal, red])
        text(0, y - s * 0.68, '0' if s > 0 else '1', size.small, red)
    y = -R * FLAT
    c.stroke(line(R, R + y, R, R + y - 0.42), [normal, red])
    text(0, y - 0.66, '0', size.footnotesize, red)

    curve_text(c, 'Posttest Probability', 90, 1, 1.65, 14.4, size.Large, black)
    curve_text(c, 'Pretest Probability', 270, 1, 1.65, 14.4, size.Large, black)
    curve_text(c, 'Posttest Odds For', 111, 1, -1.15, 10, size.normalsize, black)
    curve_text(c, 'Posttest Odds Against', 69, 1, -1.15, 10, size.normalsize, black)
    curve_text(c, 'Pretest Odds Against', 249, 1, -1.15, 10, size.normalsize, black)
    curve_text(c, 'Pretest Odds For', 291, 1, -1.15, 10, size.normalsize, black)
    for middle_angle, first, second, r, sign, color in [
            (90, 'Specificity', '', 'f', '+', blue), (90, '', 'Sensitivity', 'e', '-', red),
            (270, 'Specificity', '', 'f', '-', red), (270, '', 'Sensitivity', 'e', '+', blue)]:
        left = first != ''
        turn = 1 if left == (middle_angle == 90) else -1
        curve_text(c, (first or second) + ' of Test for LR' + sign, middle_angle + turn * 33, FLAT, -1.2,
                   10, size.normalsize, color)
        curve_text(c, r + ' for LR' + sign, middle_angle + turn * 30, FLAT, 1.12, 10, size.normalsize, color)

    text(0, 3.15, r'\textsf{Posttest Probability Predictor}', size.Large)
    c.stroke(line(R, R - 2.14, R, R + 2.14), [normal, black])
    text(-3.9, 1.6, r'\textsf{Positive Test Result}')
    text(3.9, 1.6, r'\textsf{Negative Test Result}')
    text(-3.9, 0.55, r'\textsf{LR}$+$', size.normalsize, blue)
    text(3.9, 0.55, r'\textsf{LR}$-$', size.normalsize, red)

    columns = [-3.85, -0.47, 1.67, 3.81]
    rows = [-2.14, -2.6, -3.06, -3.52, -3.98]
    cells = [['Test Characterization', 'Healthy', 'Diseased'],
             ['Negative Test Result', 'TN', 'FN'],
             ['Positive Test Result', 'FP', 'TP'],
             ['Critical Ratio', 'f = FP/TN', 'e = FN/TP']]
    shaded = [(0, 0), (3, 0), (1, 2), (2, 1)]
    for i, row in enumerate(cells):
        for j, s in enumerate(row):
            x, y = columns[j], rows[i + 1]
            w, h = columns[j + 1] - x, rows[i] - y
            box = pyx.path.rect(R + x, R + y, w, h)
            if (i, j) in shaded:
                c.fill(box, [pyx.color.gray(0.89)])
            c.stroke(box, [normal, black])
            text(x + w / 2, y + h / 2, r'\textsf{%s}' % s, size.footnotesize)


# ---------- the nomogram ----------
# Example: pretest probability 25 %, sensitivity 0.9, specificity 0.8.
# LR+ = 4.5 gives 60 % after a positive test, LR- = 0.125 gives 4 % after a negative one.
after_positive = {
    'block_type': 'type_9',
    'f1_params': pretest(pretest_parts),
    'f2_params': ratio('LR$+$', 1.0, 1000.0, 'plus', ratio_parts),
    'f3_params': posttest('Posttest $+$ (\\%)', posttest_parts),
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[25, 'x', 'x']]
}

test_positive = {
    'block_type': 'type_9',
    'f1_params': sensitivity_plus,
    'f2_params': ratio('', 1.0, 1000.0, 'plus'),
    'f3_params': specificity_plus,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[0.9, 'x', 0.8]]
}

after_negative = {
    'block_type': 'type_9',  # lies on the first block, for the second reading
    'f1_params': pretest(),
    'f2_params': ratio('LR$-$', 0.001, 1.0, 'minus'),
    'f3_params': posttest('Posttest $-$ (\\%)'),
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [['x', 'x', 'x']]
}

test_negative = {
    'block_type': 'type_9',
    'f1_params': sensitivity_minus,
    'f2_params': ratio('', 0.001, 1.0, 'minus'),
    'f3_params': specificity_minus,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[0.9, 'x', 0.8]]
}

main_params = {
    'filename': 'ex_bayes_circular.pdf',
    'paper_width': 2 * R,
    'paper_height': 2 * R,
    'block_params': [after_positive, test_positive, after_negative, test_negative],
    'transformations': [('scale paper',)],
    'draw_isopleths': False,  # True draws the index lines of the example
    'isopleth_params': [{'color': 'ForestGreen', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.08}],
    'post_func': finish,
}

Nomographer(main_params)
