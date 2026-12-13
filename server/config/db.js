const mongoose = require('mongoose');

/**
 * Connects to MongoDB using MONGO_URI.
 * Configures sensible timeouts and logs connection host on success.
 */
const connectDB = async (uri = process.env.MONGO_URI || process.env.MONGODB_URI) => {
  if (!uri) {
    throw new Error('MONGO_URI (or MONGODB_URI) is not defined in environment variables.');
  }

  mongoose.set('strictQuery', true);

  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  if (process.env.NODE_ENV !== 'test') {
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  }
  return conn;
};

module.exports = connectDB;
