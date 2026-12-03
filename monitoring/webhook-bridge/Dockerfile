FROM alpine:3.24

RUN apk upgrade --no-cache && apk add --no-cache python3

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

COPY app.py /app/app.py

USER 10001:10001

EXPOSE 9876
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:9876/health', timeout=3).close()" || exit 1
CMD ["python3", "/app/app.py"]
