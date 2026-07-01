const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const DRAWINGS_DIR = path.join(__dirname, 'drawings');

if (!fs.existsSync(DRAWINGS_DIR)) {
  fs.mkdirSync(DRAWINGS_DIR);
}

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/save') {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        const { sessionId, imageData } = JSON.parse(body);
        if (!sessionId || !imageData) {
          res.writeHead(400);
          return res.end('Missing sessionId or imageData');
        }

        const base64Data = imageData.replace(/^data:image\/png;base64,/, '');
        const filePath = path.join(DRAWINGS_DIR, `${sessionId}.png`);
        
        fs.writeFile(filePath, base64Data, 'base64', (err) => {
          if (err) {
            console.error('Save error:', err);
            res.writeHead(500);
            res.end('Error saving file');
          } else {
            console.log(`Saved session: ${sessionId}.png`);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true }));
          }
        });
      } catch (err) {
        res.writeHead(400);
        res.end('Invalid JSON');
      }
    });
    return;
  }

  let filePath = req.url === '/' ? '/index.html' : req.url;
  // Prevent directory traversal
  filePath = path.join(__dirname, filePath.replace(/\.\./g, ''));
  
  const extname = String(path.extname(filePath)).toLowerCase();
  const contentType = MIME_TYPES[extname] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404);
        res.end('File Not Found');
      } else {
        res.writeHead(500);
        res.end('Server Error: ' + err.code);
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content, 'utf-8');
    }
  });
});

server.listen(PORT, () => {
  console.log(`Custom server running at http://localhost:${PORT}`);
  console.log(`Auto-saves will be stored in ${DRAWINGS_DIR}`);
});
