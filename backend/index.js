const express = require('express');
const cors = require('cors');
const NodeGeocoder = require('node-geocoder');
require('dotenv').config();

const app = express();
const PORT = 5000;
app.use(cors());
app.use(express.json());

// Redis optional - graceful fallback
let redisClient = null;
let redisEnabled = false;

async function initRedis() {
  try {
    const Redis = require('redis');
    redisClient = Redis.createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
    await redisClient.connect();
    redisEnabled = true;
    console.log('✅ Redis connected - caching enabled');
  } catch (error) {
    console.log('⚠️ Redis unavailable - running without cache');
    redisEnabled = false;
  }
}

initRedis();

const geocoder = NodeGeocoder({ 
  provider: 'opencage', 
  apiKey: 'CHANGE_TO_YOUR_OPENCAGE_KEY' // Optional
});

const API_KEY = process.env.API_KEY;
const BASE_URL = 'https://api.openweathermap.org/data/2.5';

// Cache functions
const cacheWeather = async (city, data) => {
  if (redisEnabled && redisClient) {
    await redisClient.setEx(`weather:${city.toLowerCase()}`, 600, JSON.stringify(data));
  }
};

const getCachedWeather = async (city) => {
  if (redisEnabled && redisClient) {
    return await redisClient.get(`weather:${city.toLowerCase()}`);
  }
  return null;
};

// CURRENT WEATHER ONLY
const fetchWeather = async (city) => {
  const cache = await getCachedWeather(city);
  if (cache) {
    console.log(`📦 Cache hit for ${city}`);
    return JSON.parse(cache);
  }

  console.log(`🌐 Fetching current weather for ${city}`);
  
  const currentResponse = await fetch(`${BASE_URL}/weather?q=${city}&appid=${API_KEY}&units=metric`);
  const current = await currentResponse.json();

  const result = { current };
  await cacheWeather(city, result);
  return result;
};

// Routes
app.get('/', (req, res) => {
  res.json({ 
    message: '🚀 Weather API working!',
    endpoints: ['GET /weather/Bangalore', 'GET /weather/geo/12.97/77.59']
  });
});

app.get('/weather/:city', async (req, res) => {
  try {
    const { city } = req.params;
    const data = await fetchWeather(city);
    res.json(data);
  } catch (error) {
    res.status(400).json({ error: 'City not found' });
  }
});

app.get('/weather/geo/:lat/:lon', async (req, res) => {
  try {
    const { lat, lon } = req.params;
    const currentResponse = await fetch(`${BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`);
    const current = await currentResponse.json();
    const result = { current };
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: 'Location invalid' });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📊 Redis: ${redisEnabled ? 'Enabled' : 'Disabled (no caching)'}`);
});
