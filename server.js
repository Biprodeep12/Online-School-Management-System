const path = require('path');
const express = require('express');
const cors = require('cors');
const { initDb } = require('./src/db');

const dashboardRoutes = require('./src/routes/dashboard');
const classesRoutes = require('./src/routes/classes');
const studentsRoutes = require('./src/routes/students');
const teachersRoutes = require('./src/routes/teachers');
const subjectsRoutes = require('./src/routes/subjects');
const assignmentsRoutes = require('./src/routes/assignments');
const attendanceRoutes = require('./src/routes/attendance');
const marksRoutes = require('./src/routes/marks');

function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  // Healthcheck
  app.get('/api/health', (req, res) => {
    res.json({ ok: true, service: 'OSMS Prototype API', timestamp: new Date().toISOString() });
  });

  // API routes
  app.use('/api', dashboardRoutes);
  app.use('/api/classes', classesRoutes);
  app.use('/api/students', studentsRoutes);
  app.use('/api/teachers', teachersRoutes);
  app.use('/api/subjects', subjectsRoutes);
  app.use('/api/assignments', assignmentsRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/marks', marksRoutes);

  // Static frontend
  const publicDir = path.join(__dirname, 'public');
  app.use(express.static(publicDir));

  // Fallback for root or SPA navigation
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API endpoint not found' });
    }
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  // Centralized error handler
  app.use((err, req, res, _next) => {
    const message = err && err.message ? err.message : 'Internal Server Error';
    if (message.includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'A duplicate record already exists for that identifier or combination.' });
    }
    if (message.includes('FOREIGN KEY constraint failed')) {
      return res.status(400).json({ error: 'Referenced class, student, teacher, or subject does not exist.' });
    }
    if (message.includes('Invalid marks') || message.includes('Marks obtained must be')) {
      return res.status(400).json({ error: message });
    }
    console.error('[OSMS API Error]', err);
    res.status(500).json({ error: message });
  });

  return app;
}

async function startServer(port = process.env.PORT || 3000) {
  await initDb();
  const app = createApp();
  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      const actualPort = server.address().port;
      console.log(`OSMS Server running at http://localhost:${actualPort}`);
      resolve({ app, server, port: actualPort });
    });
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start OSMS server:', err);
    process.exit(1);
  });
}

module.exports = { createApp, startServer };
