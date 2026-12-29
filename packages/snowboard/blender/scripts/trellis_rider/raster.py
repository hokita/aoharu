import numpy as np


def resize(pixels, height, width=None):
    source_height, source_width = pixels.shape[:2]
    width = width or max(1, round(source_width * height / source_height))
    ys = np.clip((np.arange(height) + 0.5) * source_height / height - 0.5, 0, source_height - 1)
    xs = np.clip((np.arange(width) + 0.5) * source_width / width - 0.5, 0, source_width - 1)
    y0, x0 = np.floor(ys).astype(int), np.floor(xs).astype(int)
    y1, x1 = np.minimum(y0 + 1, source_height - 1), np.minimum(x0 + 1, source_width - 1)
    fy, fx = (ys - y0)[:, None, None], (xs - x0)[None, :, None]
    top = pixels[y0][:, x0] * (1 - fx) + pixels[y0][:, x1] * fx
    bottom = pixels[y1][:, x0] * (1 - fx) + pixels[y1][:, x1] * fx
    return (top * (1 - fy) + bottom * fy).astype(np.float32)


def bounding_box(mask):
    rows, columns = np.where(mask.any(axis=1))[0], np.where(mask.any(axis=0))[0]
    return rows[0], rows[-1] + 1, columns[0], columns[-1] + 1
