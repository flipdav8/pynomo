"""
    ex_tree_height.py

    How tall is that tree? The nomogram is the scene itself: the end of the
    shadow, the top of the tree and the sun are on one line.

    height of the tree / shadow of the tree = height of a stick / shadow of the stick

    Measure the shadow of the tree and the shadow of a stick of one metre. A line from the
    tree's shadow (on the ground) to the stick's shadow (in the sky) crosses the trunk
    at the height of the tree.

    How it works:
        The sun is so far away that all its rays are parallel. The projection
            x' = x / (1 - x / FAR + y / HIGH),  y' = y / (1 - x / FAR + y / HIGH)
        keeps lines straight and brings the points at infinity, where parallel lines meet,
        down to a line in the sky.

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


FAR, HIGH = 200.0, 20.0  # metres
ACROSS, UP = 0.21, 0.56  # cm

ink = pyx.color.rgb(0.20, 0.16, 0.10)
brown = pyx.color.rgb(0.42, 0.22, 0.06)
earth = pyx.color.rgb(0.30, 0.34, 0.12)
orange = pyx.color.rgb(0.78, 0.33, 0.0)


def place(x, y, w=1.0):
    """the point (x, y) in metres; w = 0 is the point at infinity in the direction (x, y)"""
    d = w - x / FAR + y / HIGH
    return ACROSS * x / d, UP * y / d


def shadow_x(s):
    return place(-s, 0.0)[0]


def shadow_y(s):
    return 0.0


def tree_x(h):
    return 0.0


def tree_y(h):
    return place(0.0, h)[1]


def sun_x(p):
    return place(p, 1.0, 0.0)[0]


def sun_y(p):
    return place(p, 1.0, 0.0)[1]


shadow = scale('Tree shadow (m)', 1.0, 80.0, shadow_x, shadow_y, 'none',
               ticks(1.0, 80.0, shadow_x, shadow_y, 1,
                     every(5, 30, 5, 0.4, True, 0.75, size.normalsize) + every(40, 80, 10, 0.4, True, 0.75, size.normalsize)
                     + every(1, 30, 1, 0.22) + every(32, 58, 2, 0.22) + every(65, 75, 10, 0.22), earth))
tree = scale('Tree height (m)', 1.0, 60.0, tree_x, tree_y, 'none',
             ticks(1.0, 60.0, tree_x, tree_y, -1,
                   every(2, 14, 2, 0.35, True, 0.65) + every(20, 30, 5, 0.35, True, 0.65) + every(40, 60, 20, 0.35, True, 0.65)
                   + every(1, 30, 1, 0.2) + every(35, 55, 5, 0.2), brown, along=False))
sun = scale('Stick shadow (m)', 0.2, 2.2, sun_x, sun_y, 'none',
            ticks(0.2, 2.2, sun_x, sun_y, -1,
                  every(0.2, 2.2, 0.2, 0.4, True, 0.75, size.normalsize) + every(0.25, 2.15, 0.1, 0.13)
                  + every(0.3, 2.1, 0.2, 0.25), orange)
            + ticks(0.2, 2.2, sun_x, sun_y, 1,
                    [(1.0 / math.tan(math.radians(d)), 0.3, r'$%d^\circ$' % d, 0.65, size.footnotesize)
                     for d in (25, 30, 35, 40, 45, 50, 60, 70)], orange))


def background(c):
    circle, rect = pyx.path.circle, pyx.path.rect
    left, right, top = -13.6, 15.2, 16.6
    c.fill(rect(left, 0, right - left, top), [pyx.color.rgb(0.90, 0.96, 1.0)])
    c.fill(rect(left, -3.6, right - left, 3.6), [pyx.color.rgb(0.86, 0.92, 0.74)])
    x, y = 13.2, 15.0
    for i in range(16):
        t = math.radians(22.5 * i)
        c.stroke(pyx.path.line(x + 0.95 * math.cos(t), y + 0.95 * math.sin(t), x + 1.35 * math.cos(t), y + 1.35 * math.sin(t)),
                 [pyx.color.rgb(0.98, 0.72, 0.15), pyx.style.linewidth.THick])
    c.fill(circle(x, y, 0.8), [pyx.color.rgb(1.0, 0.82, 0.25)])
    # the shadow on the ground
    c.fill(curve([(0.5, -0.02), (-4.0, -0.02), (-9.5, -0.02), (-9.9, -0.35), (-8.2, -0.62), (-5.6, -0.5), (-4.0, -0.22), (0.5, -0.12)]),
           [pyx.color.rgb(0.72, 0.80, 0.58)])
    leaf = pyx.color.rgb(0.72, 0.86, 0.62)
    for x, y, r in ((0, 7.3, 1.9), (-1.5, 6.0, 1.6), (1.5, 6.0, 1.6), (-1.9, 4.5, 1.4), (1.9, 4.5, 1.4), (0, 4.9, 1.9)):
        c.fill(circle(x, y, r), [leaf])
    c.fill(curve([(-0.75, 0.0), (-0.4, 0.8), (-0.32, 4.4), (0.32, 4.4), (0.4, 0.8), (0.75, 0.0)]), [pyx.color.rgb(0.87, 0.75, 0.60)])
    # a stick of one metre with its shadow
    c.stroke(pyx.path.line(9.5, 0.0, 9.5, 1.5), [brown, pyx.style.linewidth.THICK])
    c.stroke(pyx.path.line(9.5, -0.04, 8.3, -0.04), [pyx.color.rgb(0.55, 0.65, 0.40), pyx.style.linewidth.THICK])


def foreground(c):
    left = pyx.text.halign.left
    write(c, -13.0, 15.5, 'How Tall Is That Tree?', size.Huge, ink, left)
    write(c, -13.0, 14.4, '1. Measure the shadow of the tree.', size.normalsize, ink, left)
    write(c, -13.0, 13.8, '2. Stand a one metre stick upright and measure its shadow.', size.normalsize, ink, left)
    write(c, -13.0, 13.2, '3. Join the two. The line crosses the trunk at the height.', size.normalsize, ink, left)
    write(c, -5.5, -1.5, 'Shadow of the tree (m)', size.large, earth)
    write(c, 10.0, 0.75, '1 m', size.small, brown, left)
    write(c, 0.4, -0.7, 'Height (m)', size.large, brown, left)
    slope = math.degrees(math.atan2(sun_y(1.6) - sun_y(1.0), sun_x(1.6) - sun_x(1.0)))
    x, y = sun_x(1.4), sun_y(1.4)
    write(c, x + 0.35, y - 1.35, 'Shadow of the stick (m)', size.large, orange, angle=slope)
    write(c, x - 0.3, y + 1.15, 'height of the sun', size.small, orange, angle=slope)
    write(c, 0.8, -2.6, 'Tree shadow 12 m, stick shadow 0.8 m: the tree is 15 m tall.', size.normalsize, ink)


scene = {
    'block_type': 'type_9',
    'f1_params': shadow,
    'f2_params': tree,
    'f3_params': sun,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[12.0, 'x', 0.8]],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_tree_height.pdf',
    'paper_width': 20.0,
    'paper_height': 13.0,
    'block_params': [scene],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
