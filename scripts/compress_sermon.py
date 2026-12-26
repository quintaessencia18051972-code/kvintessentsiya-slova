#!/usr/bin/env python3
"""Compress and podcast-normalize a sermon MP3 for Квинтэссенция Слова.

Usage:
  python3 scripts/compress_sermon.py <input.mp3> <output.mp3> --title "..." --album "..." [--year 2026] [--bitrate 64k]
"""
import argparse
import json
import os
import subprocess
import sys


def probe_duration(path: str) -> float:
    out = subprocess.check_output([
        "ffprobe", "-v", "quiet", "-print_format", "json", "-show_format", path
    ])
    return float(json.loads(out)["format"]["duration"])


def main() -> int:
    parser = argparse.ArgumentParser(description="Compress and normalize sermon MP3")
    parser.add_argument("src", help="Input audio file")
    parser.add_argument("dst", help="Output compressed MP3 path")
    parser.add_argument("--title", required=True, help="ID3 title tag")
    parser.add_argument("--album", required=True, help="ID3 album (series) tag")
    parser.add_argument("--artist", default="Квинтэссенция Слова", help="ID3 artist tag")
    parser.add_argument("--year", default="2026", help="ID3 year")
    parser.add_argument("--bitrate", default="64k", help="Target mono bitrate (default 64k)")
    args = parser.parse_args()

    os.makedirs(os.path.dirname(os.path.abspath(args.dst)), exist_ok=True)
    dur = probe_duration(args.src)
    src_mb = os.path.getsize(args.src) / (1024 * 1024)

    cmd = [
        "ffmpeg", "-y", "-v", "error", "-i", args.src,
        "-ac", "1", "-ar", "44100", "-b:a", args.bitrate,
        "-af", "highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11",
        "-id3v2_version", "3",
        "-metadata", f"title={args.title}",
        "-metadata", f"artist={args.artist}",
        "-metadata", f"album={args.album}",
        "-metadata", f"date={args.year}",
        args.dst,
    ]
    subprocess.check_call(cmd)
    dst_mb = os.path.getsize(args.dst) / (1024 * 1024)

    result = {
        "file": os.path.basename(args.dst),
        "duration_sec": int(round(dur)),
        "duration_min": int(round(dur / 60)),
        "src_mb": round(src_mb, 1),
        "dst_mb": round(dst_mb, 1),
    }
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
