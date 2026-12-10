import http from 'http';

function checkUrl(url) {
  return new Promise((resolve) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          url,
          status: res.statusCode,
          length: data.length,
          preview: data.substring(0, 150)
        });
      });
    }).on('error', (err) => {
      resolve({ url, error: err.message });
    });
  });
}

async function run() {
  const serverHealth = await checkUrl('http://localhost:5000/api/health');
  console.log('[Backend API]:', JSON.stringify(serverHealth, null, 2));

  const clientHome = await checkUrl('http://localhost:5173/');
  console.log('[Frontend Vite]:', JSON.stringify(clientHome, null, 2));

  const routesApi = await checkUrl('http://localhost:5000/api/routes');
  console.log('[Backend Routes]:', JSON.stringify(routesApi, null, 2));
}

run();
