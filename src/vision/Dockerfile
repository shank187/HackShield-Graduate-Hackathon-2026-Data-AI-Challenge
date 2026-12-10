# Optional car-damage model, run apart from the app: it has no internet access and no app data.
# Ultralytics and the weights are AGPL-3.0; see NOTICE.
FROM python:3.12-slim
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.15.0 torchvision==0.29.2 \
 && pip install --no-cache-dir ultralytics==8.4.233 \
 && pip uninstall -y opencv-python \
 && pip install --no-cache-dir --force-reinstall --no-deps opencv-python-headless==5.1.0.95
# The weights are fetched at build time, pinned to one commit and checked; they are not in git.
RUN mkdir -m 755 /model
ADD --chmod=444 --checksum=sha256:0ac6087cacf87479177619e4411fe347f387e00c21bdf3688a2014225aa5eb06 \
    https://huggingface.co/abdullahg7/AUTOPS-yolo_models/resolve/a20e620aa749c3edee56713cdde174919c1f3c2b/V3.0.8.4.226/best.pt /model/best.pt
COPY server.py NOTICE /app/
ENV YOLO_OFFLINE=true YOLO_CONFIG_DIR=/tmp MPLCONFIGDIR=/tmp HOME=/tmp PYTHONDONTWRITEBYTECODE=1 OPENCV_IO_MAX_IMAGE_PIXELS=50000000
USER 10001
CMD ["python", "/app/server.py"]
