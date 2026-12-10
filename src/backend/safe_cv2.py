"""OpenCV with its decode limit. Import cv2 from here, never directly.

A small file can unpack into a huge picture. OpenCV reads the limit when it is first imported, so
setting it in one reader was too late whenever another module imported cv2 before it.
"""

import os

os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", "50000000")

import cv2

__all__ = ["cv2"]
