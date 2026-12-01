FROM node:22-bookworm-slim

# Install LibreOffice (for DOCX -> PDF on Linux) and Hindi/English fonts
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice-writer \
    fonts-noto-core \
    fonts-lohit-deva \
    fonts-liberation \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Node dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Install Playwright Chromium browser and its OS dependencies inside the project
ENV PLAYWRIGHT_BROWSERS_PATH=0
RUN npx playwright install chromium --with-deps

# Copy application source and templates
COPY . .

ENV NODE_ENV=production
EXPOSE 3001

CMD ["npm", "start"]
