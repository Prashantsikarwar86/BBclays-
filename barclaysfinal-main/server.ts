import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

// Import Vercel API handlers
import setupHandler from './api/cxml/setup.js';
import checkoutHandler from './api/cxml/checkout.js';
import orderHandler from './api/cxml/order.js';
import invoiceHandler from './api/cxml/invoice.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8080;

app.use(cors());

// Parse incoming requests
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
// For cXML which might come as text/xml or similar
app.use(express.text({ type: ['text/xml', 'application/xml'], limit: '10mb' }));

// Route API requests to the handlers
app.all('/api/cxml/setup', (req, res) => setupHandler(req, res));
app.all('/api/cxml/checkout', (req, res) => checkoutHandler(req, res));
app.all('/api/cxml/order', (req, res) => orderHandler(req, res));
app.all('/api/cxml/invoice', (req, res) => invoiceHandler(req, res));

// Serve static files from the Vite build directory
const distPath = path.join(__dirname, 'dist');
app.use(express.static(distPath));

// For all other routes, serve index.html (React Router support)
app.use((req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
