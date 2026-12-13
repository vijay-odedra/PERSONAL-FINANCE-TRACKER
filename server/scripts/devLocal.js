const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { MongoMemoryServer } = require('mongodb-memory-server');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'finpulse_local_dev_jwt_secret_key_change_in_prod';
}

if (!process.env.CLIENT_URL) {
  process.env.CLIENT_URL = 'http://localhost:5173,http://localhost:5174';
}

const app = require('../app');
const connectDB = require('../config/db');

const PORT = process.env.PORT || 5000;

async function startLocal() {
  let mongoServer = null;

  try {
    if (!process.env.JWT_SECRET) {
      process.env.JWT_SECRET = 'finpulse_local_dev_jwt_secret_key_change_in_prod';
    }

    if (!process.env.CLIENT_URL) {
      process.env.CLIENT_URL = 'http://localhost:5173,http://localhost:5174';
    }

    let mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
      const dbPath = path.join(__dirname, '..', '.local-db');
      fs.mkdirSync(dbPath, { recursive: true });
      mongoServer = await MongoMemoryServer.create({
        instance: {
          dbPath,
          storageEngine: 'wiredTiger',
        },
      });
      mongoUri = mongoServer.getUri('personal_finance_tracker');
      console.log('Started local MongoDB instance (persisted in server/.local-db)');
    }

    await connectDB(mongoUri);

    const server = app.listen(PORT, () => {
      console.log(`Backend API running on http://localhost:${PORT}`);
    });

    const shutdown = async () => {
      server.close(async () => {
        if (mongoServer) {
          await mongoServer.stop();
        }
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error('Failed to start local server:', error.message);
    if (mongoServer) {
      await mongoServer.stop();
    }
    process.exit(1);
  }
}

startLocal();
