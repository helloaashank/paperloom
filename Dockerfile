FROM node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    VIRTUAL_ENV=/opt/paperloom-venv \
    PAPERLOOM_PYTHON=/opt/paperloom-venv/bin/python \
    PAPERLOOM_ICC_PROFILE=/usr/share/color/icc/ghostscript/srgb.icc

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    python3 python3-venv python3-pip \
    libreoffice-writer libreoffice-calc libreoffice-impress \
    poppler-utils qpdf ghostscript icc-profiles-free \
    ocrmypdf tesseract-ocr tesseract-ocr-eng \
    fonts-dejavu-core fontconfig \
    libcairo2 libgdk-pixbuf-2.0-0 libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz0b \
    && rm -rf /var/lib/apt/lists/*

RUN python3 -m venv "$VIRTUAL_ENV" \
    && "$VIRTUAL_ENV/bin/pip" install --no-cache-dir --upgrade pip \
    && corepack enable \
    && corepack prepare pnpm@11.25.0 --activate

ENV PATH="/opt/paperloom-venv/bin:${PATH}"
WORKDIR /app
COPY server/requirements.txt ./server/requirements.txt
RUN pip install --no-cache-dir -r server/requirements.txt
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

ENV NODE_ENV=production
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server/index.mjs"]
