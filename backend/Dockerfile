FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

EXPOSE 3001

# Create or update the schema and the base foods, then start the API.
CMD ["sh", "-c", "npm run db:init && npm start"]
