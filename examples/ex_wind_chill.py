"""
    ex_wind_chill.py

    Wind chill between two thermometers: what the air feels like in the wind.

    Index of Environment Canada and the US National Weather Service:
        W = 13.12 + 0.6215 T - 11.37 V^0.16 + 0.3965 T V^0.16
        T air temperature in degrees Celsius, V wind in km/h

    A line from the wind through the air temperature ends at the wind chill.

    How it works:
        For one wind the formula is W = A T + B. All lines from T on one
        upright scale to A T + B on another meet in a single point, so every wind
        has its place. A projection then brings the light winds, which
        are far away, closer.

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


DEGREE = 0.27  # cm for one degree on the left thermometer
FEELS = 4.6  # distance of the right thermometer before the projection
NEARER = 0.02  # strength of the projection
STRETCH = 1.1  # of the drawing, sideways
MIDDLE = -17.0  # the temperature at the height 0

ink = pyx.color.rgb(0.12, 0.18, 0.28)
blue = pyx.color.rgb(0.05, 0.33, 0.62)
red = pyx.color.rgb(0.75, 0.10, 0.12)
teal = pyx.color.rgb(0.0, 0.42, 0.45)


def place(x, t):
    d = 1.0 - NEARER * x
    return STRETCH * x / d, DEGREE * (t - MIDDLE) / d


def wind_point(v):
    a = 0.6215 + 0.3965 * v ** 0.16
    b = 13.12 - 11.37 * v ** 0.16
    return place(FEELS / (1.0 - a), b / (1.0 - a))


def air_y(t):
    return place(0.0, t)[1]


def feels_y(t):
    return place(FEELS, t)[1]


X_FEELS = place(FEELS, 0.0)[0]


def fahrenheit(first, last):
    """marks at round degrees Fahrenheit"""
    return [((f - 32) / 1.8, 0.25, '$%d$' % f, 0.6, size.footnotesize) for f in range(first, last + 1, 20)]


wind = scale('Wind (km/h)', 5.0, 100.0, lambda v: wind_point(v)[0], lambda v: wind_point(v)[1], 'none',
             ticks(5.0, 100.0, lambda v: wind_point(v)[0], lambda v: wind_point(v)[1], 1,
                   every(5, 5, 1, 0.35, True, 0.65) + every(10, 40, 10, 0.35, True, 0.65) + every(60, 100, 20, 0.35, True, 0.65)
                   + every(15, 35, 10, 0.35, True, 0.65) + every(6, 40, 1, 0.18) + every(45, 95, 5, 0.18), teal))
air = scale('Air (deg. C)', -40.0, 10.0, lambda t: 0.0, air_y, 'none',
            ticks(-40.0, 10.0, lambda t: 0.0, air_y, -1,
                  every(-40, 10, 10, 0.4, True, 0.8, size.normalsize, form='$%g$') + every(-35, 5, 10, 0.3) + every(-39, 9, 1, 0.17), blue, along=False)
            + ticks(-40.0, 10.0, lambda t: 0.0, air_y, 1, fahrenheit(-40, 40), blue, along=False))
feels = scale('Feels like (deg. C)', -68.0, 10.0, lambda t: X_FEELS, feels_y, 'none',
              ticks(-68.0, 10.0, lambda t: X_FEELS, feels_y, -1,
                    every(-60, 10, 10, 0.4, True, 0.8, size.normalsize, form='$%g$') + every(-65, 5, 10, 0.3) + every(-68, 9, 1, 0.17), red, along=False)
              + ticks(-68.0, 10.0, lambda t: X_FEELS, feels_y, 1, fahrenheit(-80, 40), red, along=False))


def thermometer(c, x, low, high, glass, fluid):
    """the outline of a thermometer behind a scale"""
    points = [(x + 1.45 * math.cos(math.radians(i)), high + 0.5 + 0.6 * math.sin(math.radians(i))) for i in range(0, 181, 10)]
    points += [(x + 1.75 * math.cos(math.radians(i)), low - 1.6 + 1.75 * math.sin(math.radians(i))) for i in range(146, 395, 8)]
    c.fill(curve(points), [glass])
    c.stroke(curve(points), [fluid, pyx.style.linewidth.thick])
    c.fill(pyx.path.circle(x, low - 1.7, 1.0), [fluid])
    c.stroke(pyx.path.line(x, low - 1.4, x, low), [fluid, pyx.style.linewidth.THICK])


# wind chill, colour and time until skin freezes, from Environment Canada
FROSTBITE = [(-28, -40, (1.0, 0.90, 0.62), '10 to 30 min'), (-40, -48, (1.0, 0.77, 0.50), '5 to 10 min'),
             (-48, -55, (0.98, 0.62, 0.48), '2 to 5 min'), (-55, -68, (0.92, 0.45, 0.45), 'under 2 min')]


def background(c):
    pale = pyx.color.rgb(0.86, 0.94, 0.97)
    for warm, cold, color, text in FROSTBITE:
        c.fill(pyx.path.rect(X_FEELS, feels_y(cold), 5.0, feels_y(warm) - feels_y(cold)), [pyx.color.rgb(*color)])
    # a cloud that blows
    x, y = wind_point(5.0)
    x, y = x - 2.0, y - 0.6
    for dx, dy, r in ((0, 0, 1.5), (-1.5, -0.3, 1.2), (-0.7, 0.9, 1.2), (0.6, 0.8, 1.0), (-0.4, -0.8, 1.2)):
        c.fill(pyx.path.circle(x + dx, y + dy, r), [pale])
    c.fill(pyx.path.circle(x + 0.35, y + 0.45, 0.13), [ink])
    c.fill(pyx.path.circle(x - 0.45, y + 0.4, 0.13), [ink])
    c.stroke(pyx.path.circle(x + 0.75, y - 0.35, 0.24), [ink, pyx.style.linewidth.thick])
    for k in range(3):  # gusts
        points = [(x + 2.3 + 0.12 * i, y - 1.0 - 0.75 * k + 0.16 * math.sin(0.35 * i + k)) for i in range(int(48 - 9 * k))]
        c.stroke(pyx.path.path(pyx.path.moveto(*points[0]), *[pyx.path.lineto(*p) for p in points[1:]]),
                 [pyx.color.rgb(0.70, 0.85, 0.90), pyx.style.linewidth.THICK])
    white = pyx.color.rgb.white
    thermometer(c, 0.0, air_y(-40.0), air_y(10.0), pyx.color.rgb(0.95, 0.98, 1.0), blue)
    thermometer(c, X_FEELS, feels_y(-68.0), feels_y(10.0), pyx.color.rgb(1.0, 0.97, 0.96), red)


def foreground(c):
    left = pyx.text.halign.left
    x = wind_point(5.0)[0]
    top = air_y(10.0) + 1.6
    write(c, 0, top, 'Air', size.Large, blue)
    write(c, X_FEELS, feels_y(10.0) + 1.6, 'Feels like', size.Large, red)
    write(c, wind_point(20.0)[0] - 0.7, wind_point(20.0)[1] + 1.6, 'Wind (km per hour)', size.large, teal, angle=16.0)
    write(c, x - 2.4, -3.0, 'Wind Chill', size.Huge, ink, left)
    for i, text in enumerate(('A line from the wind through the', 'air temperature ends at what', 'it feels like.', '',
                              r'$-10$ degrees and 30 km per hour', r'feel like $-20$.')):
        write(c, x - 2.4, -4.3 - 0.7 * i, text, size.large, ink, left)
    for x_scale, y in ((0.0, air_y(-40.0)), (X_FEELS, feels_y(-68.0))):
        write(c, x_scale + 0.75, y - 0.42, r'$^\circ$C', size.footnotesize, ink)
        write(c, x_scale - 0.7, y - 0.42, r'$^\circ$F', size.footnotesize, ink)
    write(c, X_FEELS + 1.65, feels_y(-25.5), 'Bare skin freezes in', size.small, ink, left)
    for warm, cold, color, text in FROSTBITE:
        write(c, X_FEELS + 2.0, feels_y((warm + cold) / 2.0), text, size.normalsize, ink, left)


chill = {
    'block_type': 'type_9',
    'f1_params': wind,
    'f2_params': air,
    'f3_params': feels,
    'transform_ini': False,
    'ignore_transforms': True,
    'isopleth_values': [[30.0, -10.0, 'x']],
}


# transformations is empty: the scales are already in cm
main_params = {
    'filename': 'ex_wind_chill.pdf',
    'paper_width': 20.0,
    'paper_height': 20.0,
    'block_params': [chill],
    'transformations': [],
    'draw_isopleths': True,
    'isopleth_params': [{'color': 'Red', 'linewidth': 'thick', 'linestyle': 'dashed', 'circle_size': 0.1}],
    'pre_func': background,
    'post_func': foreground,
}

Nomographer(main_params)
