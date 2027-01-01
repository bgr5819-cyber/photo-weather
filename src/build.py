# Joins the parts into one file: python3 build.py
import pathlib
d = pathlib.Path(__file__).parent
h = (d / "index.html").read_text()
h = h.replace('<link rel="stylesheet" href="leaflet.css">', "<style>" + (d / "leaflet.css").read_text() + "</style>")
for f in ("leaflet.js", "places.js", "astro.js", "tides.js", "map.js", "skyview.js", "aurora.js", "app.js"):
    tag = f'<script src="{f}"></script>'
    assert tag in h, f
    h = h.replace(tag, "<script>\n" + (d / f).read_text().replace("</script", "<\\/script") + "</script>")
if not (d.parent / ".nojekyll").exists(): (d / "Photo Weather.html").write_text(h)

# site/ is what goes online: the same page plus what a phone needs to install it
import shutil
site = d.parent if (d.parent / ".nojekyll").exists() else d / "site"; site.mkdir(exist_ok=True)   # in the repository, the top folder is the website
app = ("""<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" href="icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Photo Weather"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">""")
(site / "index.html").write_text(h.replace("<!--app-->", app))
for f in ("manifest.webmanifest", "sw.js", "icon-180.png", "icon-192.png", "icon-512.png"):
    shutil.copyfile(d / f, site / f)
