const express = require('express');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const { getDevServerUrl, getMockBackendUrl, getViteDevPort, loadEnv } = require('./e2e-env.cjs');

loadEnv();

function spawnProcess(cmd, args, name, env = process.env) {
  const p = spawn(cmd, args, { stdio: 'inherit', shell: true, env });
  p.on('exit', (code) => {
    console.log(`${name} exited with ${code}`);
    process.exit(code ?? 1);
  });
  return p;
}

async function runProductionBuild(mockBackendUrl) {
  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
  if (process.env.E2E_SKIP_BUILD === '1') {
    if (!fs.existsSync(distIndex)) {
      console.error('E2E_SKIP_BUILD=1, but dist/index.html is missing');
      process.exit(1);
    }
    console.log('E2E_SKIP_BUILD=1 — skipping production build, using existing dist/');
    return;
  }

  console.log(`Building for e2e (VITE_BASE_URL=${mockBackendUrl})...`);
  await new Promise((resolve, reject) => {
    const build = spawn('npm', ['run', 'build'], {
      stdio: 'inherit',
      shell: true,
      // VITE_USE_CHAT_MOCK фиксируем в e2e-сборке явно: мок-чат нужен e2e-тестам
      // чата независимо от локального .env (раньше тесты полагались на
      // localStorage.E2E_MOCK_CHAT, который приложение больше не читает).
      // E2E_SKIP_BUILD=1 использует существующий dist — собирайте его с этой
      // переменной, иначе мок-чат будет выключен.
      env: { ...process.env, VITE_BASE_URL: mockBackendUrl, VITE_USE_CHAT_MOCK: 'true' },
    });
    build.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`npm run build exited with ${code}`));
      }
    });
  });
}

const vitePort = getViteDevPort();
const devServerUrl = getDevServerUrl();
const mockBackendUrl = getMockBackendUrl();

let mock;

function shutdown() {
  if (mock) {
    mock.kill('SIGTERM');
  }
  process.exit(0);
}

async function waitForUrl(url, timeout = 120000, interval = 250) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      http.get(url, (res) => {
        res.destroy();
        resolve();
      }).on('error', () => {
        if (Date.now() - start > timeout) {
          reject(new Error(`Timeout waiting for ${url}`));
        } else {
          setTimeout(check, interval);
        }
      });
    };
    check();
  });
}

async function main() {
  mock = spawnProcess('node', ['scripts/mock-backend.cjs'], 'mock-backend');

  try {
    await runProductionBuild(mockBackendUrl);
  } catch (error) {
    console.error('E2e production build failed:', error.message);
    mock.kill();
    process.exit(1);
  }

  const app = express();
  const distPath = path.join(__dirname, '..', 'dist');

  // --- ЯВНЫЕ ОБРАБОТЧИКИ ДЛЯ SPA-МАРШРУТОВ (ДО СТАТИКИ) ---
  app.get('/auth/complete-email', (req, res) => {
    console.log('[Express] 🔵 Explicit SPA handler for /auth/complete-email');
    res.sendFile(path.join(distPath, 'index.html'));
  });
  app.get('/auth/password-reset/confirm', (req, res) => {
    console.log('[Express] 🔵 Explicit SPA handler for /auth/password-reset/confirm');
    res.sendFile(path.join(distPath, 'index.html'));
  });

  // Логирование всех запросов
  app.use((req, res, next) => {
    console.log(`[Express] ${req.method} ${req.url}`);
    next();
  });

  // Статика
  app.use(express.static(distPath));

  // Финальный fallback для всех остальных GET-запросов
  app.get('*', (req, res) => {
    console.log(`[Express] Final fallback for ${req.url} → index.html`);
    res.sendFile(path.join(distPath, 'index.html'));
  });

  const server = app.listen(vitePort, 'localhost', () => {
    console.log(`Preview server started on ${devServerUrl}`);
  });

  await waitForUrl(devServerUrl);
  console.log(`Preview (${devServerUrl}) and mock backend (${mockBackendUrl}) are ready`);

  process.on('SIGINT', () => {
    server.close();
    shutdown();
  });
  process.on('SIGTERM', () => {
    server.close();
    shutdown();
  });
}

main().catch((error) => {
  console.error('Failed to start e2e preview stack:', error);
  if (mock) {
    mock.kill();
  }
  process.exit(1);
});
