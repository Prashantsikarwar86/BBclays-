FROM node:22-alpine

WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./

# Install dependencies
RUN npm ci

# Copy all project files
COPY . .

# Argument to determine build mode (development or production)
ARG BUILD_MODE=production
ENV NODE_ENV=$BUILD_MODE

# Build the Vite project for the specified mode
RUN npm run build:${BUILD_MODE}

# Expose the port Express will run on
EXPOSE 8080

# Start the Express server using tsx
CMD ["npx", "tsx", "server.ts"]
