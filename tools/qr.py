#!/usr/bin/env python3
"""
Make the QR code for the gift box: SVG files and 3D-printable STL files.

    uv run --with segno python tools/qr.py              # defaults below
    uv run --with segno python tools/qr.py --size 80    # 80 mm plate

(or: pip install segno, then: python3 tools/qr.py)

Output, in print/ :
    qr.svg            black on white, true size in mm (view, test, or print on paper)
    qr-modules.svg    only the black squares (import into CAD or a slicer to emboss)
    qr.png            picture for a quick phone scan test
    qr-plate.stl      the light base plate
    qr-code.stl       the dark raised squares (same position as the plate)
    qr-combined.stl   plate + squares in one file (one-colour printer + colour change)
"""
import argparse
import os
import struct
import zlib

import segno

DEFAULT_URL = "https://bbolgradov.github.io/xmas-box-gift/"


def build_grid(url, error, border):
    qr = segno.make(url, error=error, boost_error=False, micro=False)
    core = [list(row) for row in qr.matrix]
    n = len(core) + 2 * border
    grid = [[False] * n for _ in range(n)]
    for y, row in enumerate(core):
        for x, v in enumerate(row):
            grid[y + border][x + border] = bool(v)
    return qr, grid


def runs(row):
    """(start, length) of each run of dark cells in a row."""
    out, x = [], 0
    while x < len(row):
        if row[x]:
            s = x
            while x < len(row) and row[x]:
                x += 1
            out.append((s, x - s))
        else:
            x += 1
    return out


def write_svg(path, grid, mm, background):
    n = len(grid)
    d = "".join(f"M{x} {y}h{w}v1h-{w}z" for y, row in enumerate(grid) for x, w in runs(row))
    bg = f'<rect width="{n}" height="{n}" fill="#fff"/>' if background else ""
    size = f"{n * mm:.3f}mm"
    with open(path, "w") as f:
        f.write(
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" '
            f'viewBox="0 0 {n} {n}" shape-rendering="crispEdges">{bg}'
            f'<path fill="#000" d="{d}"/></svg>\n'
        )


def write_png(path, grid, px):
    n = len(grid) * px
    raw = bytearray()
    for row in grid:
        line = bytearray([0])  # filter type 0
        for v in row:
            line += bytes([0 if v else 255]) * px
        raw += line * px
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 0, 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(bytes(raw), 9)))
        f.write(chunk(b"IEND", b""))


def box(x0, y0, z0, x1, y1, z1):
    """12 triangles of an axis-aligned box, normals outward."""
    p = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
         (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    quads = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (3, 0, 4, 7)]
    tris = []
    for a, b, c, d in quads:
        tris += [(p[a], p[b], p[c]), (p[a], p[c], p[d])]
    return tris


def code_mesh(grid, mm, z0, z1):
    """Watertight mesh of the dark squares: top, bottom, and walls only on outer edges."""
    n = len(grid)
    dark = lambda x, y: 0 <= x < n and 0 <= y < n and grid[y][x]
    # Grid row 0 is the top of the code, so flip y to keep the print readable from above.
    X = lambda i: round(i * mm, 4)
    Y = lambda j: round((n - j) * mm, 4)
    tris = []
    for j in range(n):
        for i in range(n):
            if not grid[j][i]:
                continue
            x0, x1, ya, yb = X(i), X(i + 1), Y(j + 1), Y(j)  # ya < yb
            tris += [((x0, ya, z1), (x1, ya, z1), (x1, yb, z1)), ((x0, ya, z1), (x1, yb, z1), (x0, yb, z1))]
            tris += [((x0, ya, z0), (x1, yb, z0), (x1, ya, z0)), ((x0, ya, z0), (x0, yb, z0), (x1, yb, z0))]
            if not dark(i - 1, j):  # left wall (-x)
                tris += [((x0, ya, z0), (x0, yb, z1), (x0, yb, z0)), ((x0, ya, z0), (x0, ya, z1), (x0, yb, z1))]
            if not dark(i + 1, j):  # right wall (+x)
                tris += [((x1, ya, z0), (x1, yb, z0), (x1, yb, z1)), ((x1, ya, z0), (x1, yb, z1), (x1, ya, z1))]
            if not dark(i, j + 1):  # lower wall in the picture (-y)
                tris += [((x0, ya, z0), (x1, ya, z0), (x1, ya, z1)), ((x0, ya, z0), (x1, ya, z1), (x0, ya, z1))]
            if not dark(i, j - 1):  # upper wall in the picture (+y)
                tris += [((x0, yb, z0), (x1, yb, z1), (x1, yb, z0)), ((x0, yb, z0), (x0, yb, z1), (x1, yb, z1))]
    return tris


def write_stl(path, tris, name):
    def normal(a, b, c):
        u = [b[k] - a[k] for k in range(3)]
        v = [c[k] - a[k] for k in range(3)]
        nx, ny, nz = u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]
        ln = (nx * nx + ny * ny + nz * nz) ** 0.5 or 1.0
        return nx / ln, ny / ln, nz / ln
    with open(path, "wb") as f:
        f.write(name.encode()[:80].ljust(80, b" "))
        f.write(struct.pack("<I", len(tris)))
        for a, b, c in tris:
            f.write(struct.pack("<3f", *normal(a, b, c)))
            for v in (a, b, c):
                f.write(struct.pack("<3f", *v))
            f.write(b"\0\0")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--url", default=DEFAULT_URL)
    ap.add_argument("--size", type=float, default=60.0, help="plate width and height in mm (default 60)")
    ap.add_argument("--border", type=int, default=3, help="light border around the code, in squares (default 3)")
    ap.add_argument("--base", type=float, default=2.0, help="plate thickness in mm (default 2.0)")
    ap.add_argument("--relief", type=float, default=1.0, help="height of the raised squares in mm (default 1.0)")
    ap.add_argument("--error", default="l", choices="lmqh", help="error correction level (default l)")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "print"))
    a = ap.parse_args()

    qr, grid = build_grid(a.url, a.error, a.border)
    n = len(grid)
    mm = a.size / n
    out = os.path.abspath(a.out)
    os.makedirs(out, exist_ok=True)

    write_svg(os.path.join(out, "qr.svg"), grid, mm, background=True)
    write_svg(os.path.join(out, "qr-modules.svg"), grid, mm, background=False)
    write_png(os.path.join(out, "qr.png"), grid, 12)

    top = a.base + a.relief
    plate = box(0, 0, 0, round(n * mm, 4), round(n * mm, 4), a.base)
    code = code_mesh(grid, mm, a.base, top)
    write_stl(os.path.join(out, "qr-plate.stl"), plate, "qr plate")
    write_stl(os.path.join(out, "qr-code.stl"), code, "qr code")
    # In the combined file the squares go 0.2 mm into the plate, so slicers join them.
    write_stl(os.path.join(out, "qr-combined.stl"), plate + code_mesh(grid, mm, a.base - 0.2, top), "qr combined")

    print(f"URL:            {a.url}")
    print(f"QR:             version {qr.version}, error level {qr.error}, {n - 2 * a.border}x{n - 2 * a.border} squares + {a.border} border")
    print(f"Plate:          {n * mm:.1f} x {n * mm:.1f} x {a.base:.1f} mm")
    print(f"Square size:    {mm:.2f} mm")
    print(f"Raised squares: {a.base:.1f} -> {top:.1f} mm  (colour change at {a.base:.1f} mm)")
    print(f"Files in:       {out}")


if __name__ == "__main__":
    main()
