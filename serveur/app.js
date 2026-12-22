// Application Express du mode serveur : l'API, sa documentation et le site commun aux deux modes.
// server.js la démarre ; les tests l'importent.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { choixValide, compter, exporterCsv, lireCode, nettoyerNom, nomFichierCsv, nouveauCode, nouveauJeton, total } from '../site/js/session.js';
import { exporterCsvHumeur, moyenne } from '../site/js/humeur.js';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const SITE = path.join(RACINE, 'site');

/**
 * Page d'accueil servie par une instance : la même que sur GitHub Pages, sauf la balise qui annonce le
 * mode. Lève une erreur si la balise manque, pour ne pas servir en silence une page en pair-à-pair.
 */
export function pageModeServeur(html) {
    const page = html.replace('<meta name="esvp-mode" content="p2p">', '<meta name="esvp-mode" content="serveur">');
    if (page === html) throw new Error('site/index.html : balise esvp-mode introuvable');
    return page;
}

const PAGE_ACCUEIL = pageModeServeur(readFileSync(path.join(SITE, 'index.html'), 'utf8'));

export const app = express();

// Middleware
app.use(express.json());

// La page d'accueil passe avant les fichiers du site : elle annonce le mode serveur.
app.get(['/', '/index.html'], (req, res) => {
    res.type('html').set('Cache-Control', 'no-cache').send(PAGE_ACCUEIL);
});
app.use(express.static(SITE, { index: false }));

// Swagger configuration
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'ESVP Live & Mood Swing API',
      version: '1.0.0',
      description: 'API documentation for ESVP Live and Mood Swing applications',
      contact: {
        name: 'API Support'
      }
    },
    servers: [{ url: '/', description: 'This instance' }]
  },
  apis: [fileURLToPath(import.meta.url)]
};

const swaggerDocs = swaggerJsdoc(swaggerOptions);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocs));

// Sessions gardées en mémoire. Les règles (codes, décompte, CSV) sont celles de la page. Un code ne sert
// qu'à une session, tous outils confondus : le participant n'a pas à dire lequel il rejoint.
const codes = new Map(); // code → session

class Sessions {
    constructor(outil) {
        this.outil = outil;
        this.parId = new Map();
    }

    creer(name) {
        let pinCode;
        do pinCode = nouveauCode();
        while (codes.has(pinCode));
        const session = { id: randomUUID(), outil: this.outil, name, pinCode, facilitatorKey: nouveauJeton(), votes: new Map(), historique: [] };
        this.parId.set(session.id, session);
        codes.set(pinCode, session);
        return session;
    }

    parCode(code) {
        const session = codes.get(code);
        return session?.outil === this.outil ? session : null;
    }

    /** Remplace le vote d'un participant ; Mood Swing garde une trace de chaque changement. */
    voter(session, userId, choix) {
        if (session.votes.get(userId) === choix) return;
        session.votes.set(userId, choix);
        if (this.outil === 'humeur') session.historique.push({ t: Date.now(), totaux: this.totaux(session) });
    }

    totaux(session) {
        return compter(session.votes.values(), this.outil);
    }

    supprimer(session) {
        this.parId.delete(session.id);
        codes.delete(session.pinCode);
    }
}

const sessionsEsvp = new Sessions('esvp');
const sessionsHumeur = new Sessions('humeur');

// Traitements communs aux deux outils

const creer = (sessions) => (req, res) => {
    const name = nettoyerNom(req.body.name);
    if (!name) return res.status(400).json({ error: 'Session name is required' });
    const { id, pinCode, facilitatorKey } = sessions.creer(name);
    res.json({ id, name, pinCode, facilitatorKey });
};

const rejoindre = (sessions) => (req, res) => {
    if (!req.body.pinCode) return res.status(400).json({ error: 'Pin code is required' });
    const session = sessions.parCode(lireCode(req.body.pinCode));
    if (!session) return res.status(404).json({ error: 'Session not found' });
    res.json({ id: session.id, name: session.name });
};

const voter = (sessions, champ) => (req, res) => {
    const { userId, [champ]: choix } = req.body;
    if (typeof userId !== 'string' || !userId || userId.length > 100 || !choixValide(sessions.outil, choix)) {
        return res.status(400).json({ error: `User ID and a valid ${champ} are required` });
    }
    const session = sessions.parId.get(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    sessions.voter(session, userId, choix);
    res.status(200).send();
};

const supprimer = (sessions) => (req, res) => {
    sessions.supprimer(req.session);
    res.status(204).end();
};

/** Seul l'animateur, qui a reçu la clé à la création, lit les résultats ou supprime la session. */
const reserveAnimateur = (sessions) => (req, res, next) => {
    const session = sessions.parId.get(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (req.get('X-Facilitator-Key') !== session.facilitatorKey) {
        return res.status(403).json({ error: 'Facilitator key required' });
    }
    req.session = session;
    next();
};

const envoyerCsv = (res, fichier, contenu) => res.type('text/csv').attachment(fichier).send(contenu);

// API Routes

/**
 * @swagger
 * components:
 *   securitySchemes:
 *     FacilitatorKey:
 *       type: apiKey
 *       in: header
 *       name: X-Facilitator-Key
 *   schemas:
 *     Session:
 *       type: object
 *       required:
 *         - id
 *         - name
 *         - pinCode
 *       properties:
 *         id:
 *           type: string
 *           description: The auto-generated UUID of the session
 *         name:
 *           type: string
 *           description: The name of the session
 *         pinCode:
 *           type: string
 *           description: The unique pin code for joining the session
 *     CreatedSession:
 *       allOf:
 *         - $ref: '#/components/schemas/Session'
 *         - type: object
 *           properties:
 *             facilitatorKey:
 *               type: string
 *               description: Secret key, required to read the results or delete the session
 *     Vote:
 *       type: object
 *       required:
 *         - userId
 *         - profile
 *       properties:
 *         userId:
 *           type: string
 *           description: The ID of the user submitting the vote
 *         profile:
 *           type: string
 *           enum: [EXPLORER, SHOPPER, VACATIONER, PRISONER]
 *           description: The ESVP profile selected by the user
 *     SessionResults:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: The session ID
 *         name:
 *           type: string
 *           description: The name of the session
 *         results:
 *           type: object
 *           properties:
 *             EXPLORER:
 *               type: integer
 *               description: Number of Explorer votes
 *             SHOPPER:
 *               type: integer
 *               description: Number of Shopper votes
 *             VACATIONER:
 *               type: integer
 *               description: Number of Vacationer votes
 *             PRISONER:
 *               type: integer
 *               description: Number of Prisoner votes
 */

/**
 * @swagger
 * /api/sessions:
 *   post:
 *     summary: Create a new ESVP session
 *     tags: [ESVP]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *             properties:
 *               name:
 *                 type: string
 *                 description: The name of the session
 *     responses:
 *       200:
 *         description: The session was successfully created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/CreatedSession'
 *       400:
 *         description: Missing required fields
 */
app.post('/api/sessions', creer(sessionsEsvp));

/**
 * @swagger
 * /api/sessions/join:
 *   post:
 *     summary: Join an existing ESVP session using a pin code
 *     tags: [ESVP]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - pinCode
 *             properties:
 *               pinCode:
 *                 type: string
 *                 description: The pin code of the session to join
 *     responses:
 *       200:
 *         description: Successfully joined the session
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 id:
 *                   type: string
 *                   description: The session ID
 *                 name:
 *                   type: string
 *                   description: The name of the session
 *       400:
 *         description: Missing pin code
 *       404:
 *         description: Session not found
 */
app.post('/api/sessions/join', rejoindre(sessionsEsvp));

/**
 * @swagger
 * /api/sessions/{id}/name:
 *   put:
 *     summary: Update the name of an ESVP session (currently not supported)
 *     tags: [ESVP]
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: The session ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *             properties:
 *               name:
 *                 type: string
 *                 description: The new name for the session
 *     responses:
 *       400:
 *         description: Session names cannot be modified after creation
 */
app.put('/api/sessions/:id/name', (req, res) => {
    // Session names cannot be modified after creation
    res.status(400).json({ error: 'Session names cannot be modified after creation' });
});

/**
 * @swagger
 * /api/sessions/{id}/votes:
 *   post:
 *     summary: Submit a vote for an ESVP session
 *     tags: [ESVP]
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: The session ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Vote'
 *     responses:
 *       200:
 *         description: Vote successfully submitted
 *       400:
 *         description: Missing required fields
 *       404:
 *         description: Session not found
 */
app.post('/api/sessions/:id/votes', voter(sessionsEsvp, 'profile'));

/**
 * @swagger
 * /api/sessions/{id}/results:
 *   get:
 *     summary: Get the results of an ESVP session (facilitator only)
 *     tags: [ESVP]
 *     security:
 *       - FacilitatorKey: []
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: The session ID
 *       - in: query
 *         name: format
 *         schema:
 *           type: string
 *           enum: [json, csv]
 *         required: false
 *         description: Response format (default is json)
 *     responses:
 *       200:
 *         description: Session results retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SessionResults'
 *           text/csv:
 *             schema:
 *               type: string
 *               format: binary
 *       403:
 *         description: Missing or wrong facilitator key
 *       404:
 *         description: Session not found
 */
app.get('/api/sessions/:id/results', reserveAnimateur(sessionsEsvp), (req, res) => {
    const { id, name } = req.session;
    const results = sessionsEsvp.totaux(req.session);
    if (req.query.format === 'csv') return envoyerCsv(res, nomFichierCsv(name), exporterCsv({ nom: name, totaux: results }));
    res.set('Cache-Control', 'no-store').json({ id, name, results });
});

/**
 * @swagger
 * /api/sessions/{id}:
 *   delete:
 *     summary: Delete an ESVP session and its votes (facilitator only)
 *     tags: [ESVP]
 *     security:
 *       - FacilitatorKey: []
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: The session ID
 *     responses:
 *       204:
 *         description: Session deleted
 *       403:
 *         description: Missing or wrong facilitator key
 *       404:
 *         description: Session not found
 */
app.delete('/api/sessions/:id', reserveAnimateur(sessionsEsvp), supprimer(sessionsEsvp));

// Mood Swing API Routes

/**
 * @swagger
 * components:
 *   schemas:
 *     MoodVote:
 *       type: object
 *       required:
 *         - userId
 *         - level
 *       properties:
 *         userId:
 *           type: string
 *           description: The ID of the user submitting the vote
 *         level:
 *           type: integer
 *           minimum: 1
 *           maximum: 10
 *           description: The mood level (1-10) selected by the user
 *     MoodSessionResults:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: The session ID
 *         name:
 *           type: string
 *           description: The name of the session
 *         current:
 *           $ref: '#/components/schemas/MoodReading'
 *         history:
 *           type: array
 *           description: One reading per vote change, oldest first
 *           items:
 *             allOf:
 *               - $ref: '#/components/schemas/MoodReading'
 *               - type: object
 *                 properties:
 *                   timestamp:
 *                     type: string
 *                     format: date-time
 *     MoodReading:
 *       type: object
 *       properties:
 *         results:
 *           type: object
 *           description: Number of votes for each level, from 1 to 10
 *           additionalProperties:
 *             type: integer
 *         averageMood:
 *           type: number
 *           nullable: true
 *           description: Average level, null when there is no vote
 *         totalVotes:
 *           type: integer
 */

/**
 * @swagger
 * /api/mood-swing/sessions:
 *   post:
 *     summary: Create a new Mood Swing session
 *     tags: [Mood Swing]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *             properties:
 *               name:
 *                 type: string
 *                 description: The name of the session
 *     responses:
 *       200:
 *         description: The session was successfully created
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/CreatedSession'
 *       400:
 *         description: Missing required fields
 */
app.post('/api/mood-swing/sessions', creer(sessionsHumeur));

/**
 * @swagger
 * /api/mood-swing/sessions/join:
 *   post:
 *     summary: Join an existing Mood Swing session using a pin code
 *     tags: [Mood Swing]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - pinCode
 *             properties:
 *               pinCode:
 *                 type: string
 *                 description: The pin code of the session to join
 *     responses:
 *       200:
 *         description: Successfully joined the session
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 id:
 *                   type: string
 *                   description: The session ID
 *                 name:
 *                   type: string
 *                   description: The name of the session
 *       400:
 *         description: Missing pin code
 *       404:
 *         description: Session not found
 */
app.post('/api/mood-swing/sessions/join', rejoindre(sessionsHumeur));

/**
 * @swagger
 * /api/mood-swing/sessions/{id}/votes:
 *   post:
 *     summary: Submit a vote for a Mood Swing session
 *     tags: [Mood Swing]
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: The session ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/MoodVote'
 *     responses:
 *       200:
 *         description: Vote successfully submitted
 *       400:
 *         description: Missing required fields or invalid level
 *       404:
 *         description: Session not found
 */
app.post('/api/mood-swing/sessions/:id/votes', voter(sessionsHumeur, 'level'));

/**
 * @swagger
 * /api/mood-swing/sessions/{id}/results:
 *   get:
 *     summary: Get the results of a Mood Swing session (facilitator only)
 *     tags: [Mood Swing]
 *     security:
 *       - FacilitatorKey: []
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: The session ID
 *       - in: query
 *         name: format
 *         schema:
 *           type: string
 *           enum: [json, csv]
 *         required: false
 *         description: Response format (default is json). The CSV adds one reading per minute.
 *       - in: query
 *         name: since
 *         schema:
 *           type: integer
 *         required: false
 *         description: Skips this many readings of the history (JSON only)
 *     responses:
 *       200:
 *         description: Session results retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MoodSessionResults'
 *           text/csv:
 *             schema:
 *               type: string
 *               format: binary
 *       403:
 *         description: Missing or wrong facilitator key
 *       404:
 *         description: Session not found
 */
app.get('/api/mood-swing/sessions/:id/results', reserveAnimateur(sessionsHumeur), (req, res) => {
    const { id, name, historique } = req.session;
    const totaux = sessionsHumeur.totaux(req.session);
    if (req.query.format === 'csv') {
        return envoyerCsv(res, nomFichierCsv(name, new Date(), 'mood_swing'), exporterCsvHumeur({ nom: name, totaux, historique }));
    }
    const mesure = (t) => ({ results: t, averageMood: moyenne(t), totalVotes: total(t) });
    const since = Math.max(0, Number.parseInt(req.query.since, 10) || 0);
    res.set('Cache-Control', 'no-store').json({
        id,
        name,
        current: mesure(totaux),
        history: historique.slice(since).map((h) => ({ timestamp: new Date(h.t), ...mesure(h.totaux) }))
    });
});

/**
 * @swagger
 * /api/mood-swing/sessions/{id}:
 *   delete:
 *     summary: Delete a Mood Swing session and its votes (facilitator only)
 *     tags: [Mood Swing]
 *     security:
 *       - FacilitatorKey: []
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: The session ID
 *     responses:
 *       204:
 *         description: Session deleted
 *       403:
 *         description: Missing or wrong facilitator key
 *       404:
 *         description: Session not found
 */
app.delete('/api/mood-swing/sessions/:id', reserveAnimateur(sessionsHumeur), supprimer(sessionsHumeur));

// Add the /json/kotlinx-serialization endpoint for compatibility
app.get('/json/kotlinx-serialization', (req, res) => {
    res.json({ hello: 'world' });
});

// Adresses des écrans d'avant la migration
app.get(['/esvp-live', '/esvp-live.html'], (req, res) => res.redirect('/#/esvp'));
app.get(['/mood-swing', '/mood-swing.html'], (req, res) => res.redirect('/#/mood-swing'));

// Toute autre page renvoie à l'accueil (dont l'ancienne adresse /home.html)
app.get('*', (req, res) => {
    res.redirect('/');
});
