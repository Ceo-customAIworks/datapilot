FROM node:20-slim

WORKDIR /srv

COPY package.json package-lock.json ./
RUN npm ci

COPY . ./

# Baked in at build time (Next.js embeds NEXT_PUBLIC_* into the client bundle).
# Override per environment, e.g. a Codespaces forwarded backend URL.
ARG NEXT_PUBLIC_API_URL=http://localhost:8000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV PORT=3000

RUN npm run build

EXPOSE 3000
CMD ["npm", "start"]
