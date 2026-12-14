# Motor independente e não modificado; licença AGPL-3.0 preservada no próprio serviço.
FROM python:3.12.8-slim-bookworm
ARG KIT_COMMIT=afd698eb24e510a1a07accaf6fd42fb9a9d78b6c
RUN apt-get update && apt-get install -y --no-install-recommends chromium git ca-certificates \
    && useradd --create-home --uid 10001 gmskit \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /kit
RUN git init . && git remote add origin https://github.com/Mahanaicoach/google-maps-scraper-kit.git \
    && git fetch --depth 1 origin "$KIT_COMMIT" && git checkout --detach FETCH_HEAD \
    && test "$(git rev-parse HEAD)" = "$KIT_COMMIT" \
    && mkdir -p .engine/data && chown -R gmskit:gmskit .engine
USER gmskit
ENV CHROME=/usr/bin/chromium PYTHONUNBUFFERED=1
EXPOSE 8080
CMD ["python", "engine/serve.py", "--host", "0.0.0.0", "--port", "8080"]
