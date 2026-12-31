"""
    ex_fish_weight.py

    A fish that weighs itself: weight of a trout from a tape measure.

    weight (lb) = length (in) * girth (in)^2 / 800

    A line from the length (over the head) to the girth (along the belly), drawn
    on to the tail, ends at the weight. The girth is measured around the thickest part.

    How it works:
        All three scales lie on one curve of the third degree that crosses
        itself, y^2 = x^2 (x + 1). With m = y / x and t = (m - 1) / (m + 1), three
        of its points are on a line when t1 * t2 * t3 = 1. The loop has t < 0 and the
        tail has t > 0, so two values on the body multiply to one on the tail.
        A projection then bends the endless tail into the shape of a fin.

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


K = -1.25  # the projection: this line, just left of the nose, goes to infinity
WIDTH, HEIGHT = 4.4, 4.6  # stretch the fish, in cm
POWER = 0.6  # of the values that are multiplied
LENGTH_0 = 13.0  # length at the tip of the nose, in inches
WEIGHT_1 = 2.8 * 50.0 ** POWER  # places 50 lb on the tail
INCH, KG = 2.54, 0.45359237

ink = pyx.color.rgb(0.05, 0.22, 0.32)
blue = pyx.color.rgb(0.05, 0.30, 0.60)
green = pyx.color.rgb(0.0, 0.40, 0.25)
red = pyx.color.rgb(0.72, 0.08, 0.08)


def fish(t):
    """the point of the fish for a parameter; mirrored so that the length is on the back"""
    m = (1.0 + t) / (1.0 - t)
    x = m * m - 1.0
    return WIDTH * x / (x - K), -HEIGHT * m * x / (x - K)


# t1 * t2 * t3 = 1 with t1 ~ 1 / length^p, t2 ~ 1 / girth^2p and t3 ~ weight^p
def length_t(u):
    return -(LENGTH_0 / u) ** POWER


def weight_t(w):
    return w ** POWER / WEIGHT_1


def girth_t(u):
    return -WEIGHT_1 * (800.0 / LENGTH_0) ** POWER / u ** (2.0 * POWER)


def points(t):
    return (lambda u: fish(t(u))[0]), (lambda u: fish(t(u))[1])


length_x, length_y = points(length_t)
girth_x, girth_y = points(girth_t)
weight_x, weight_y = points(weight_t)

length = scale('Length (in)', 10.0, 50.0, length_x, length_y, 'none',
               ticks(10.0, 50.0, length_x, length_y, 1,
                     every(10, 30, 5, 0.35, True, 0.68, size.normalsize) + every(40, 50, 10, 0.35, True, 0.68, size.normalsize)
                     + every(11, 49, 1, 0.18), blue)
               + ticks(10.0, 50.0, length_x, length_y, -1,
                       every(30, 120, 10, 0.3, True, 0.62, size.footnotesize, 1 / INCH) + every(35, 125, 10, 0.18, unit=1 / INCH), blue))
girth = scale('Girth (in)', 6.0, 35.0, girth_x, girth_y, 'none',
              ticks(6.0, 35.0, girth_x, girth_y, 1,
                    every(6, 6, 1, 0.35, True, 0.68, size.normalsize) + every(10, 35, 5, 0.35, True, 0.68, size.normalsize)
                    + every(7, 34, 1, 0.18), green)
              + ticks(6.0, 35.0, girth_x, girth_y, -1,
                      every(20, 80, 10, 0.3, True, 0.62, size.footnotesize, 1 / INCH) + every(25, 85, 10, 0.18, unit=1 / INCH), green))
weight = scale('Weight (lb)', 0.4, 60.0, weight_x, weight_y, 'none',
               ticks(0.4, 60.0, weight_x, weight_y, 1,
                     every(1, 1, 1, 0.3, True, 0.62) + every(3, 3, 1, 0.3, True, 0.62) + every(5, 5, 1, 0.3, True, 0.62)
                     + every(10, 60, 10, 0.3, True, 0.7, size.normalsize) + every(2, 9, 1, 0.18) + every(15, 55, 10, 0.18), red)
               + ticks(0.4, 60.0, weight_x, weight_y, -1,
                       every(1, 1, 1, 0.3, True, 0.62, size.footnotesize, 1 / KG) + every(2, 2, 1, 0.3, True, 0.62, size.footnotesize, 1 / KG)
                       + every(5, 25, 5, 0.3, True, 0.62, size.footnotesize, 1 / KG)
                       + every(3, 9, 1, 0.18, unit=1 / KG), red))


def arc(x, y, r, first, last):
    """an arc of a circle, angles in degrees"""
    points = [(x + r * math.cos(math.radians(first + (last - first) * i / 24.0)),
               y + r * math.sin(math.radians(first + (last - first) * i / 24.0))) for i in range(25)]
    return pyx.path.path(pyx.path.moveto(*points[0]), *[pyx.path.lineto(*p) for p in points[1:]])


def background(c):
    path = pyx.path
    skin, fin = pyx.color.rgb(0.80, 0.91, 0.93), pyx.color.rgb(0.99, 0.80, 0.66)
    ray = pyx.color.rgb(0.93, 0.62, 0.45)
    body = [fish((m - 1.0) / (m + 1.0)) for m in [math.sin(math.radians(i)) for i in range(-89, 90)]]
    lower = [fish(weight_t(0.02 + 60.0 * (i / 60.0) ** 2)) for i in range(61)]
    x, y = lower[-1]

    def edge(k):
        """the end of the tail, k = -1 at the upper tip and 1 at the lower one"""
        k = abs(k)
        return x - 0.3 * (1.0 - k) + 2.6 * k * (1.0 - k)

    ends = [1.0 - i / 20.0 for i in range(1, 40)]
    tail = lower + [(edge(k), y * k) for k in ends] + [(px, -py) for px, py in lower[::-1]]
    c.fill(curve(tail), [fin])
    c.stroke(curve(tail), [ink])
    for i in range(-3, 4):  # rays of the tail
        k = i / 5.0
        c.stroke(path.line(edge(k) - 1.6, 0.75 * y * k, edge(k) - 0.3, 0.97 * y * k), [ray])
    top = sorted([p for p in body if -9.0 < p[0] < -3.4 and p[1] > 0])
    n = len(top) - 1.0
    back = [(px + 0.9 * i / n, py + 1.7 * math.sin(math.pi * (i / n) ** 1.3) ** 0.7) for i, (px, py) in enumerate(top[:-1])]
    c.fill(curve(top + back[::-1]), [fin])
    c.stroke(curve(top + back[::-1]), [ink])
    for i in range(3, len(back) - 2, 3):
        c.stroke(path.line(top[i][0], top[i][1], back[i][0], back[i][1] - 0.1), [ray])
    c.fill(curve(body), [skin])
    c.stroke(curve(body), [ink, pyx.style.linewidth.thick])
    for row in range(-2, 3):  # scales of the other kind
        for i in range(7):
            px, py = -10.6 + 1.1 * i + 0.55 * (row % 2), 0.62 * row
            if i < 6 - abs(row) // 2:
                c.stroke(arc(px, py, 0.38, 110, 250), [pyx.color.rgb(0.58, 0.77, 0.81)])
    c.stroke(arc(-14.6, 0.0, 2.3, -48, 48), [ink])  # gill
    c.fill(path.circle(-14.6, 0.85, 0.42), [pyx.color.rgb.white])
    c.stroke(path.circle(-14.6, 0.85, 0.42), [ink])
    c.fill(path.circle(-14.7, 0.85, 0.2), [ink])
    c.stroke(arc(-16.0, 0.35, 1.35, 270, 335), [ink, pyx.style.linewidth.thick])  # smile


def foreground(c):
    write(c, -7.5, 7.3, 'The One That Got Away', size.Huge, ink)
    write(c, -7.5, 6.4, 'fish weight from a tape measure', size.large, ink)
    write(c, -15.4, 5.2, 'Length', size.large, blue)
    write(c, -15.4, 4.7, 'inches outside, cm inside', size.footnotesize, blue)
    write(c, -6.4, -5.2, 'Girth', size.large, green)
    write(c, -6.4, -5.7, 'inches outside, cm inside', size.footnotesize, green)
    write(c, 5.9, -3.6, 'Weight', size.large, red)
    write(c, 5.9, -4.1, 'lb right, kg left', size.footnotesize, red)
    write(c, -7.5, -7.2, 'A trout of 20 in with a girth of 12 in weighs 3.6 lb.', size.normalsize, ink)
    write(c, -7.5, -7.75, 'Anglers may add up to 50 per cent.', size.footnotesize, ink)


catch = {
    'block_type': 'type_9',
    'f1_params': length,
    'f2_params': weight,
    'f3_params': girth,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[20.0, 'x', 12.0]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_fish_weight.pdf',
    'paper_width': 22.0,
    'paper_height': 14.0,
    'block_params': [catch],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Blue', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
