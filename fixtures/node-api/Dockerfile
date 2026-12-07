FROM node:latest
WORKDIR /app
ARG NPM_TOKEN
COPY . .
RUN npm ci
ENV NODE_ENV=production PORT=3000
CMD ["node", "src/server.ts"]
