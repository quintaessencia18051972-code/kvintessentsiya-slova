#!/usr/bin/env python3
"""Upload compressed MP3 files to Yandex Object Storage (kvintessentsiya-audio).

Requires YC_ACCESS_KEY_ID and YC_SECRET_ACCESS_KEY in environment.
Usage:
  python3 scripts/upload_to_yandex.py <year> <file_or_dir>
"""
import glob
import os
import sys
import boto3


def main() -> int:
    if len(sys.argv) < 3:
        print("Usage: upload_to_yandex.py <year> <file_or_dir>")
        return 1

    year = sys.argv[1].strip("/")
    target = sys.argv[2]
    bucket = os.environ.get("YC_BUCKET", "kvintessentsiya-audio")

    s3 = boto3.client(
        "s3",
        endpoint_url="https://storage.yandexcloud.net",
        region_name="ru-central1",
        aws_access_key_id=os.environ["YC_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["YC_SECRET_ACCESS_KEY"],
    )

    files = sorted(glob.glob(os.path.join(target, "*.mp3"))) if os.path.isdir(target) else [target]
    for path in files:
        name = os.path.basename(path)
        key = f"{year}/{name}"
        s3.upload_file(
            path, bucket, key,
            ExtraArgs={
                "ContentType": "audio/mpeg",
                "CacheControl": "public, max-age=31536000",
            },
        )
        print(f"Uploaded -> https://storage.yandexcloud.net/{bucket}/{key}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
