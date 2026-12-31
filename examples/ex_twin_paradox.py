"""
    ex_twin_paradox.py

    The twin paradox: one twin stays on Earth, the other flies to a star and
    back. How much does each of them age?

    years in the rocket = years on Earth * sqrt(1 - v^2)    v in units of the speed of light

    A line from the years on Earth to the years in the rocket crosses the flight
    path at the speed. At the end of the path, at the speed of light, the clock in the
    rocket stands still.

    How it works:
        An N chart: two upright scales in opposite directions, joined by a line through
        their zeros. It is crossed at a point that only depends on the ratio of the years.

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


WIDTH, HEIGHT = 17.0, 16.0  # cm
EARTH_YEARS, ROCKET_YEARS = 50.0, 20.0  # at the ends of the scales

ink = pyx.color.rgb(0.12, 0.10, 0.30)
blue = pyx.color.rgb(0.05, 0.33, 0.65)
red = pyx.color.rgb(0.75, 0.10, 0.20)
violet = pyx.color.rgb(0.38, 0.14, 0.60)


def path_part(slowness):
    """how far along the path for years in the rocket / years on Earth"""
    return 1.0 / (1.0 + slowness * EARTH_YEARS / ROCKET_YEARS)


def speed_x(v):
    return WIDTH * path_part(math.sqrt(abs(1.0 - v ** 2)))


def speed_y(v):
    return HEIGHT * path_part(math.sqrt(abs(1.0 - v ** 2)))


earth = scale('Earth years', 0.0, EARTH_YEARS, lambda t: 0.0, lambda t: HEIGHT * t / EARTH_YEARS, 'none',
              ticks(0.0, EARTH_YEARS, lambda t: 0.0, lambda t: HEIGHT * t / EARTH_YEARS, 1,
                    every(5, 50, 5, 0.4, True, 0.8, size.normalsize) + every(1, 49, 1, 0.2), blue, along=False))
rocket = scale('Rocket years', 0.0, ROCKET_YEARS, lambda t: WIDTH, lambda t: HEIGHT * (1.0 - t / ROCKET_YEARS), 'none',
               ticks(0.0, ROCKET_YEARS, lambda t: WIDTH, lambda t: HEIGHT * (1.0 - t / ROCKET_YEARS), 1,
                     every(2, 20, 2, 0.4, True, 0.8, size.normalsize) + every(1, 19, 2, 0.3) + every(0.2, 19.8, 0.2, 0.15), red, along=False))
speeds = [(v, 0.35, '%g' % v, 0.72, size.small) for v in (0.5, 0.7, 0.8, 0.9, 0.95, 0.98, 0.99, 0.995, 0.999, 0.9999)]
speeds += [(v, 0.2, '', 0.0, size.small) for v in (0.1, 0.2, 0.3, 0.4, 0.6, 0.75, 0.85, 0.91, 0.92, 0.93, 0.94, 0.96, 0.97)]
factors = [(math.sqrt(1.0 - 1.0 / g ** 2), 0.3, '%g' % g, 0.62, size.footnotesize) for g in (1.5, 2, 3, 4, 5, 7, 10, 20, 50)]
speed = scale('Speed', 0.0, 0.99999, speed_x, speed_y, 'none',
              ticks(0.1, 0.9999, speed_x, speed_y, 1, speeds, violet) + ticks(0.1, 0.9999, speed_x, speed_y, -1, factors, violet))


def background(c):
    circle, line = pyx.path.circle, pyx.path.line
    slope = math.atan2(HEIGHT, WIDTH)

    def turned(points, x, y):
        s, t = math.sin(slope), math.cos(slope)
        return curve([(x + p * t - q * s, y + p * s + q * t) for p, q in points])

    c.stroke(line(0, 0, WIDTH, HEIGHT), [pyx.color.gray(0.6), pyx.style.linestyle.dashed])
    for x, y, r in ((4.5, 13.2, 0.10), (7.0, 14.6, 0.07), (2.6, 9.4, 0.08), (12.6, 4.2, 0.09), (14.2, 7.0, 0.07), (10.8, 1.4, 0.08),
                    (9.2, 12.6, 0.06), (5.6, 10.6, 0.06), (13.6, 2.0, 0.06), (8.6, 3.2, 0.07)):
        star = [(x + (3.0 if i % 2 == 0 else 1.1) * r * math.cos(math.radians(45 * i)),
                 y + (3.0 if i % 2 == 0 else 1.1) * r * math.sin(math.radians(45 * i))) for i in range(8)]
        c.fill(curve(star), [pyx.color.rgb(0.95, 0.78, 0.25)])
    # Earth
    c.fill(circle(0, 0, 1.25), [pyx.color.rgb(0.72, 0.87, 0.98)])
    c.fill(curve([(-0.8, 0.7), (-0.1, 0.95), (0.3, 0.6), (-0.1, 0.1), (-0.6, 0.0), (-0.95, 0.3)]), [pyx.color.rgb(0.62, 0.82, 0.58)])
    c.fill(curve([(0.2, -0.2), (0.8, -0.1), (0.7, -0.7), (0.3, -1.0), (0.05, -0.6)]), [pyx.color.rgb(0.62, 0.82, 0.58)])
    c.stroke(circle(0, 0, 1.25), [blue])
    # the star at the end of the path
    c.fill(curve([(WIDTH + (1.5 if i % 2 == 0 else 0.75) * math.cos(math.radians(22.5 * i)),
                   HEIGHT + (1.5 if i % 2 == 0 else 0.75) * math.sin(math.radians(22.5 * i))) for i in range(16)]),
           [pyx.color.rgb(1.0, 0.87, 0.45)])
    # the rocket
    x, y = WIDTH * 0.17, HEIGHT * 0.17
    c.fill(turned([(-1.3, 0.35), (-2.5, 0.0), (-1.3, -0.35)], x, y), [pyx.color.rgb(1.0, 0.72, 0.25)])
    c.fill(turned([(-1.3, 0.2), (-1.95, 0.0), (-1.3, -0.2)], x, y), [pyx.color.rgb(0.95, 0.40, 0.15)])
    for s in (1, -1):
        fin = turned([(-1.3, s * 0.4), (-1.7, s * 1.0), (-0.9, s * 0.95), (-0.3, s * 0.5)], x, y)
        c.fill(fin, [pyx.color.rgb(0.90, 0.45, 0.48)])
        c.stroke(fin, [red])
    hull = turned([(-1.3, 0.4), (-0.6, 0.55), (0.4, 0.52), (1.1, 0.33), (1.7, 0.0), (1.1, -0.33), (0.4, -0.52), (-0.6, -0.55), (-1.3, -0.4)], x, y)
    c.fill(hull, [pyx.color.rgb(0.95, 0.94, 0.98)])
    c.stroke(hull, [ink, pyx.style.linewidth.thick])
    c.fill(circle(x + 0.25, y + 0.23, 0.24), [pyx.color.rgb(0.72, 0.87, 0.98)])
    c.stroke(circle(x + 0.25, y + 0.23, 0.24), [ink])


def foreground(c):
    slope = math.degrees(math.atan2(HEIGHT, WIDTH))
    write(c, 7.4, HEIGHT + 2.4, 'The Twin Paradox', size.Huge, ink)
    write(c, 0, HEIGHT + 0.8, 'Years on Earth', size.large, blue)
    write(c, WIDTH, -0.9, 'Years in the rocket', size.large, red)
    write(c, 0.58 * WIDTH - 1.05, 0.58 * HEIGHT + 1.15, 'Speed (light = 1)', size.large, violet, angle=slope)
    write(c, 0.47 * WIDTH + 0.95, 0.47 * HEIGHT - 1.05, 'times slower clock', size.normalsize, violet, angle=slope)
    write(c, 7.4, -2.2, 'Fly at 0.95 of the speed of light until 32 years have passed at home:', size.normalsize, ink)
    write(c, 7.4, -2.8, 'you come back ten years older, and your twin is 22 years ahead of you.', size.normalsize, ink)


ages = {
    'block_type': 'type_9',
    'f1_params': earth,
    'f2_params': speed,
    'f3_params': rocket,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[32.0, 0.95, 'x']],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_twin_paradox.pdf',
    'paper_width': 17.0,
    'paper_height': 16.0,
    'block_params': [ages],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
