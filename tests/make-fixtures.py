"""Draws the test pictures, so no real photo is ever committed. Needs: pip install pillow pillow-heif"""
from pathlib import Path
from PIL import Image, ImageDraw
import pillow_heif

pillow_heif.register_heif_opener()
out = Path(__file__).parent / "fixtures"

def picture(color, size=(320, 240)):
    image = Image.new("RGB", size, color)
    ImageDraw.Draw(image).ellipse((40, 60, 180, 200), fill="white")
    return image

def exif(taken=None, gps=None, offset="+07:00", orientation=None):
    data = Image.Exif()
    data[0x010F] = "Test"
    if orientation: data[0x0112] = orientation
    if taken:
        inner = data.get_ifd(0x8769)
        inner[0x9003], inner[0x9011] = taken, offset
    if gps:
        lat, lng, height = gps
        dms = lambda v: (int(abs(v)), int(abs(v) * 60 % 60), round(abs(v) * 3600 % 60, 2))
        data.get_ifd(0x8825).update({1: "N" if lat >= 0 else "S", 2: dms(lat), 3: "E" if lng >= 0 else "W", 4: dms(lng), 5: b"\0", 6: float(height)})
    return data

dalat, houston = (11.94, 108.438, 1500), (29.76, -95.37, 15)
picture("teal").save(out / "a.jpg", exif=exif("2026:12:19 17:05:00", dalat))
picture("navy").save(out / "b.jpg", exif=exif("2026:12:19 08:30:00"))
picture("olive").save(out / "c.png", exif=exif("2026:12:20 10:00:00", houston, "-06:00"))
picture("purple").save(out / "d.webp", exif=exif("2026:12:21 23:59:59", dalat))
picture("maroon").save(out / "e.heic", exif=exif("2026:12:21 07:15:00", dalat))
picture("gray").save(out / "plain.jpg")
picture("orange").save(out / "bad-date.jpg", exif=exif("2026:02:31 10:00:00", (0, 0, 0)))
picture("green", (400, 200)).save(out / "rotated.jpg", exif=exif("2026:12:05 09:00:00", orientation=6))
