FROM node:20

WORKDIR /usr/src/app

# better-sqlite3 perlu di-compile, jadi butuh build tools
RUN apt-get update && apt-get install -y python3 build-essential && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

EXPOSE 3000

CMD ["npm", "start"]
