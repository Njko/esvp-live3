// Démarre une instance du mode serveur : HTTP, et HTTPS si des certificats sont présents dans ssl/.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { app } from './serveur/app.js';

const HTTP_PORT = process.env.HTTP_PORT || 8080;
const HTTPS_PORT = process.env.HTTPS_PORT || 8443;

function lireCertificats() {
    try {
        return {
            key: fs.readFileSync(new URL('./ssl/private-key.pem', import.meta.url)),
            cert: fs.readFileSync(new URL('./ssl/certificate.pem', import.meta.url))
        };
    } catch {
        return null;
    }
}

http.createServer(app).listen(HTTP_PORT, '0.0.0.0', () => {
    console.log(`HTTP server is running on port ${HTTP_PORT} and accessible from all interfaces`);
});

const certificats = lireCertificats();
if (certificats) {
    https.createServer(certificats, app).listen(HTTPS_PORT, '0.0.0.0', () => {
        console.log(`HTTPS server is running on port ${HTTPS_PORT} and accessible from all interfaces`);
    });
} else {
    console.warn('SSL certificates not found. HTTPS server will not start.');
    console.warn('See RASPBERRY_PI_DEPLOYMENT.md for instructions on generating SSL certificates.');
}
