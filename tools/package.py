"""Produce isolated static-site archives and an optional offline demonstration bundle."""
import argparse
import json
import re
import tarfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
RELEASE = ROOT / "release"
VERSION = json.loads((ROOT / "package.json").read_text(encoding="utf8"))["version"]
PREFIX = f"MCCAG-3D-v{VERSION}"


def zip_files(target: Path, items: dict[str, Path]) -> None:
    with ZipFile(target, "w", compression=ZIP_DEFLATED, compresslevel=9) as out:
        for name, path in items.items():
            out.write(path, name)
    with ZipFile(target) as archive:
        assert archive.testzip() is None
        assert set(archive.namelist()) == set(items)
        for name, path in items.items():
            assert archive.read(name) == path.read_bytes()


def site() -> None:
    index = (DIST / "index.html").read_text(encoding="utf8")
    entries = set(re.findall(r'studio-[a-f0-9]{12}\.(?:css|js)', index))
    assert len(entries) == 2, "Run npm run build to produce the static site"
    assets = {
        "index.html", "Font.ttf", "Logo.png", "NOTICE.txt",
        "Equipment.png", "EquipmentIcons.png", "Items.png", "wardrobe.webp",
    }
    items = {k: DIST / k for k in sorted(entries | assets)}
    for path in items.values():
        assert path.is_file() and not path.is_symlink()
    zip_files(RELEASE / f"{PREFIX}-site.zip", items)
    target = RELEASE / f"{PREFIX}-site.tar.gz"
    with tarfile.open(target, "w:gz", format=tarfile.USTAR_FORMAT) as out:
        for name, path in items.items():
            info = out.gettarinfo(str(path), arcname=name)
            info.uid = info.gid = 0
            info.uname = info.gname = ""
            info.mode = 0o644
            with path.open("rb") as data:
                out.addfile(info, data)
    with tarfile.open(target, "r:gz") as archive:
        assert set(archive.getnames()) == set(items)
        for info in archive:
            assert info.isfile() and archive.extractfile(info).read() == items[info.name].read_bytes()
    print(f"Static site verified: {len(items)} files, {target.stat().st_size // 1024} KiB")


def examples() -> None:
    names = ["星翼晴空-四面展示.png", "星翼晴空-半身.png", "星翼晴空-鱼眼.png", "星翼晴空-挥手.gif", "星翼晴空-运镜.gif"]
    names += ["樱花小径.png", "樱花小径-空镜.png", "樱花小径-透明角色.png", "晴空贴纸.png", "糖果影棚.png"]
    project = RELEASE / "星翼晴空.mccag3d"
    animation = RELEASE / "星翼运镜.mccag3d"
    model = RELEASE / "星翼王冠.mcmodel"
    scene = json.loads(project.read_text(encoding="utf8"))
    accessory = json.loads(model.read_text(encoding="utf8"))
    moving = json.loads(animation.read_text(encoding="utf8"))
    assert moving["format"] == "mccag3d" and moving["generator"] == scene["generator"]
    assert moving["workspace"]["mode"] == "animate" and moving["workspace"]["track"] == "camera"
    assert len(moving["clips"][0]["camera"]["keys"]) == 3 and moving["clips"][0]["tracks"]
    assert len(scene["shots"]) == 3
    assert scene["format"] == "mccag3d" and accessory["format"] == "mcmodel"
    assert scene["identity"]["projectId"] == accessory["identity"]["sourceProjectId"]
    assert scene["generator"] == accessory["generator"] and scene["generator"]["version"] == VERSION
    assert len(accessory["textures"]) == 1 and not {"camera", "world", "clips", "shots"}.intersection(accessory)
    items = {
        "MCCAG-3D.html": RELEASE / "MCCAG-3D.html",
        "星翼王冠.mcmodel": model,
        "使用说明.txt": ROOT / "docs" / "quickstart.txt",
        "星翼晴空.mccag3d": project,
        "星翼运镜.mccag3d": animation,
        "星翼王冠.bbmodel": RELEASE / "星翼王冠.bbmodel",
    }
    new_examples = ["樱花小径.mccag3d", "樱花小径.mcmodel", "晴空贴纸.mccag3d", "糖果影棚.mccag3d", "环形灯.mcmodel"]
    for file in new_examples:
        path = RELEASE / file
        doc = json.loads(path.read_text(encoding="utf8"))
        assert doc["generator"] == scene["generator"] and doc["format"] == path.suffix[1:]
        if file == "樱花小径.mccag3d":
            assert len(doc["shots"]) == 2 and doc["render"]["width"] == 1920
            assert sum("lamp" in part for part in doc["parts"]) == 2
        elif file == "樱花小径.mcmodel":
            assert doc["parts"][0]["setPiece"] == "set" and not doc["textures"]
        elif file in ("糖果影棚.mccag3d", "环形灯.mcmodel"):
            assert any(n.get("primitive", {}).get("kind") == "torus" and n.get("emission") == 122 for n in doc["parts"])
            if file.endswith("mccag3d"):
                assert any(n.get("lamp", {}).get("kind") == "area" for n in doc["parts"])
        else:
            assert doc["photo"]["shape"] == 1 and doc["face"]["expression"] != "none"
        items[file] = path
    for name in names:
        with (RELEASE / name).open("rb") as fh:
            head = fh.read(24)
        if name.startswith("樱花小径"):
            assert int.from_bytes(head[16:20], "big") == 1920
            assert int.from_bytes(head[20:24], "big") == 1080
        assert head.startswith(b"GIF") if name.endswith(".gif") else head.startswith(b"\x89PNG")
    items.update({"成图/" + n: RELEASE / n for n in names})
    for source, name in [
        ("demo.mp4", "横版运镜-1080p.mp4"),
        ("vertical.webm", "竖版运镜-720p.webm"),
        ("uhd.mp4", "横版运镜-4K.mp4"),
    ]:
        video = ROOT / "work" / "video" / source
        if video.is_file():
            with video.open("rb") as fh:
                header = fh.read(12)
            assert header[4:8] == b"ftyp" if name.endswith(".mp4") else header.startswith(b"\x1a\x45\xdf\xa3")
            items["视频/" + name] = video
    zip_files(RELEASE / f"{PREFIX}-PC.zip", items)
    print(f"Offline package verified: {len(items)} files")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--examples", action="store_true")
    args = parser.parse_args()
    site()
    if args.examples:
        examples()
