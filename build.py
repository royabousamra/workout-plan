"""Builds dist/my-workout-plan.html (self-contained single file) plus PWA assets (manifest, icon, sw.js)."""
import base64
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

try:
    from PIL import Image, features as pil_features
except ImportError:
    Image = None
    pil_features = None

ROOT = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(ROOT, *a)

ICON_SVG = (
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'>"
    "<rect width='512' height='512' rx='112' fill='#0f766e'/>"
    "<path d='M128 256h256M96 192v128M144 160v192M368 160v192M416 192v128'"
    " stroke='#fff' stroke-width='40' stroke-linecap='round'/>"
    "</svg>\n"
)


def encode_image(path, size):
    if Image is not None:
        im = Image.open(path).convert("RGB")
        im.thumbnail((size, size))
        buf = io.BytesIO()
        use_webp = bool(pil_features and pil_features.check("webp"))
        if use_webp:
            im.save(buf, "WEBP", quality=76, method=4)
            mime = "image/webp"
        else:
            im.save(buf, "JPEG", quality=74, optimize=True)
            mime = "image/jpeg"
        return f"data:{mime};base64," + base64.b64encode(buf.getvalue()).decode()

    if shutil.which("sips"):
        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
            tmp_path = tmp.name
        try:
            subprocess.run(
                ["sips", "-s", "format", "jpeg", "-s", "formatOptions", "normal", "-Z", str(size), path, "--out", tmp_path],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            data = open(tmp_path, "rb").read()
            return "data:image/jpeg;base64," + base64.b64encode(data).decode()
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

    raise RuntimeError("Pillow (pip install pillow) is required to build images on this platform.")


def validate_content(ex_js, prog_js, fig_js):
    ex_blocks = dict(re.findall(r'^  "([^"]+)": \{([^\n]+)', ex_js, re.M))
    defined_ex = set(ex_blocks.keys())
    used_ex = set(re.findall(r'ex:"([^"]+)"', prog_js))
    defined_anim = set(re.findall(r'^    "([^"]+)": \{', fig_js, re.M))
    # Only inline photo sets for exercises actually used in programs
    img_ids = sorted(set(
        m.group(1)
        for name in used_ex
        if name in ex_blocks
        for m in [re.search(r'img:"([^"]+)"', ex_blocks[name])]
        if m
    ))

    errors = []
    missing_ex = sorted(used_ex - defined_ex)
    if missing_ex:
        errors.append(f"Exercises referenced in programs.js but missing in exercises.js: {missing_ex}")

    missing_anim = sorted(used_ex - defined_anim)
    if missing_anim:
        errors.append(f"Exercises referenced in programs.js but missing animations in figures.js: {missing_anim}")

    for img_id in img_ids:
        for k in (0, 1):
            p = P("assets", "photos", img_id, f"{k}.jpg")
            if not os.path.isfile(p):
                errors.append(f"Missing photo file: {p}")

    if not os.path.isfile(P("assets", "band-platform.png")):
        errors.append("Missing assets/band-platform.png")

    if errors:
        for err in errors:
            print("ERROR:", err, file=sys.stderr)
        sys.exit(1)

    return img_ids


def write_pwa_assets(html_bytes):
    version = hashlib.sha256(html_bytes).hexdigest()[:10]
    manifest = {
        "name": "My Strength Plan",
        "short_name": "Strength Plan",
        "description": "Guided 3-day and 4-day home strength plan with animated form demos and offline check-in tracking.",
        "start_url": "./",
        "display": "standalone",
        "background_color": "#f3f7f7",
        "theme_color": "#0f766e",
        "icons": [
            {"src": "icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any maskable"}
        ],
    }
    sw = f"""// Offline cache for My Strength Plan (build {version})
const CACHE = "workout-plan-{version}";
const CORE = ["./", "./my-workout-plan.html", "./manifest.json", "./icon.svg"];

self.addEventListener("install", e => {{
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
}});

self.addEventListener("activate", e => {{
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("workout-plan-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
}});

self.addEventListener("fetch", e => {{
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Network-first so updates arrive immediately when online, with offline cache fallback.
  e.respondWith(
    fetch(req)
      .then(res => {{
        if (res && res.ok && res.type === "basic") {{
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {{}});
        }}
        return res;
      }})
      .catch(() => caches.match(req).then(hit => hit || caches.match("./my-workout-plan.html")))
  );
}});
"""
    open(P("dist", "manifest.json"), "w", encoding="utf-8").write(json.dumps(manifest, indent=2) + "\n")
    open(P("dist", "icon.svg"), "w", encoding="utf-8").write(ICON_SVG)
    open(P("dist", "sw.js"), "w", encoding="utf-8").write(sw)
    return version


def main():
    read = lambda *p: open(P(*p), encoding="utf-8").read()
    tpl = read("src", "template.html")
    css = read("src", "styles.css")
    fig = read("src", "figures.js")
    ex_js = read("src", "exercises.js")
    prog_js = read("src", "programs.js")
    state_js = read("src", "state.js")
    app_js = read("src", "app.js")

    ids = validate_content(ex_js, prog_js, fig)
    photos = {i: [encode_image(P("assets", "photos", i, f"{k}.jpg"), 520) for k in (0, 1)] for i in ids}
    board_uri = encode_image(P("assets", "band-platform.png"), 640)

    replacements = {
        "/*STYLES_CSS*/": css,
        "/*IMG_DATA*/": "const IMG = " + json.dumps(photos) + ";",
        "/*FIG_JS*/": fig,
        "/*EXERCISES_JS*/": ex_js,
        "/*PROGRAMS_JS*/": prog_js,
        "/*STATE_JS*/": state_js,
        "/*APP_JS*/": app_js,
        "BOARD_IMG_URI": board_uri,
    }
    out = tpl
    for marker, value in replacements.items():
        if marker not in out:
            raise RuntimeError(f"Template placeholder missing: {marker}")
        out = out.replace(marker, value, 1)

    os.makedirs(P("dist"), exist_ok=True)
    out_path = P("dist", "my-workout-plan.html")
    out_bytes = out.encode("utf-8")
    open(out_path, "wb").write(out_bytes)
    ver = write_pwa_assets(out_bytes)
    fmt = "webp" if (Image is not None and pil_features and pil_features.check("webp")) else "jpeg"
    print(f"{len(ids)} photo sets ({fmt}), {len(out_bytes) / 1e6:.2f} MB -> dist/my-workout-plan.html (PWA cache {ver})")


if __name__ == "__main__":
    main()
