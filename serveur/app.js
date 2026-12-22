// Application Express du mode serveur : l'API, sa documentation, le site commun aux deux modes et, en
// attendant leur migration, les anciens écrans. server.js la démarre ; les tests l'importent.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const SITE = path.join(RACINE, 'site');
const ANCIENS_ECRANS = path.join(RACINE, 'anciens-ecrans');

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
app.use('/i18n', express.static(path.join(ANCIENS_ECRANS, 'i18n')));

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

// ESVPProfile enum equivalent
const ESVPProfile = {
    EXPLORER: 'EXPLORER',
    SHOPPER: 'SHOPPER',
    VACATIONER: 'VACATIONER',
    PRISONER: 'PRISONER'
};

// ESVPSessionRepository equivalent
class ESVPSessionRepository {
    constructor() {
        this.sessions = new Map();
        this.sessionsByPinCode = new Map();
    }

    createSession(name) {
        const id = randomUUID();
        const pinCode = this.generatePinCode();
        const session = {
            id,
            name,
            pinCode,
            votes: {}
        };
        this.sessions.set(id, session);
        this.sessionsByPinCode.set(pinCode, id);
        return session;
    }

    findSessionById(id) {
        return this.sessions.get(id) || null;
    }

    findSessionByPinCode(pinCode) {
        const sessionId = this.sessionsByPinCode.get(pinCode);
        if (!sessionId) return null;
        return this.sessions.get(sessionId);
    }

    addVote(sessionId, userId, profile) {
        const session = this.sessions.get(sessionId);
        if (!session) return null;
        session.votes[userId] = profile;
        return session;
    }

    getSessionResults(id) {
        const session = this.sessions.get(id);
        if (!session) return null;

        const results = {};
        results[ESVPProfile.EXPLORER] = 0;
        results[ESVPProfile.SHOPPER] = 0;
        results[ESVPProfile.VACATIONER] = 0;
        results[ESVPProfile.PRISONER] = 0;

        Object.values(session.votes).forEach(profile => {
            results[profile]++;
        });

        return results;
    }

    generatePinCode() {
        let pinCode;
        do {
            const firstPart = Math.floor(Math.random() * 900) + 100;
            const secondPart = Math.floor(Math.random() * 900) + 100;
            pinCode = `${firstPart}-${secondPart}`;
        } while (this.sessionsByPinCode.has(pinCode));
        return pinCode;
    }
}

// MoodSessionRepository for mood-swing application
class MoodSessionRepository {
    constructor() {
        this.sessions = new Map();
        this.sessionsByPinCode = new Map();
        this.sessionTimers = new Map(); // Store timers for each session
    }

    createSession(name) {
        const id = randomUUID();
        const pinCode = this.generatePinCode();
        const session = {
            id,
            name,
            pinCode,
            votes: {},
            history: [], // Array to store historical snapshots
            createdAt: new Date()
        };
        this.sessions.set(id, session);
        this.sessionsByPinCode.set(pinCode, id);

        // Start recording snapshots every minute
        this.startRecordingSnapshots(id);

        return session;
    }

    // Record a snapshot of the current votes
    recordSnapshot(sessionId) {
        const session = this.sessions.get(sessionId);
        if (!session) return null;

        // Create a snapshot of current votes
        const results = {};
        // Initialize all levels with 0
        for (let i = 1; i <= 10; i++) {
            results[i] = 0;
        }

        // Count votes for each level
        Object.values(session.votes).forEach(level => {
            results[level]++;
        });

        // Calculate average mood if there are votes
        const voteValues = Object.values(session.votes);
        const averageMood = voteValues.length > 0 
            ? voteValues.reduce((sum, level) => sum + level, 0) / voteValues.length 
            : 0;

        // Add snapshot to history
        session.history.push({
            timestamp: new Date(),
            results: {...results},
            averageMood: parseFloat(averageMood.toFixed(2)),
            totalVotes: voteValues.length
        });

        return session;
    }

    // Start recording snapshots every minute
    startRecordingSnapshots(sessionId) {
        // Clear any existing timer for this session
        if (this.sessionTimers.has(sessionId)) {
            clearInterval(this.sessionTimers.get(sessionId));
        }

        // Take initial snapshot
        this.recordSnapshot(sessionId);

        // Set up interval to record snapshots every minute
        const timer = setInterval(() => {
            this.recordSnapshot(sessionId);
        }, 60000); // 60000 ms = 1 minute

        timer.unref();
        this.sessionTimers.set(sessionId, timer);
    }

    findSessionById(id) {
        return this.sessions.get(id) || null;
    }

    findSessionByPinCode(pinCode) {
        const sessionId = this.sessionsByPinCode.get(pinCode);
        if (!sessionId) return null;
        return this.sessions.get(sessionId);
    }

    addVote(sessionId, userId, level) {
        const session = this.sessions.get(sessionId);
        if (!session) return null;

        // Store the previous vote if it exists
        const previousVote = session.votes[userId];

        // Update the vote
        session.votes[userId] = level;

        // If this is a new vote or the vote has changed, take a new snapshot
        if (previousVote === undefined || previousVote !== level) {
            this.recordSnapshot(sessionId);
        }

        return session;
    }

    getSessionResults(id) {
        const session = this.sessions.get(id);
        if (!session) return null;

        const results = {};
        // Initialize all levels with 0
        for (let i = 1; i <= 10; i++) {
            results[i] = 0;
        }

        // Count votes for each level
        Object.values(session.votes).forEach(level => {
            results[level]++;
        });

        // Calculate average mood if there are votes
        const voteValues = Object.values(session.votes);
        const averageMood = voteValues.length > 0 
            ? voteValues.reduce((sum, level) => sum + level, 0) / voteValues.length 
            : 0;

        return {
            current: {
                results: results,
                averageMood: parseFloat(averageMood.toFixed(2)),
                totalVotes: voteValues.length
            },
            history: session.history
        };
    }

    // Clean up timers when session is no longer needed
    cleanupSession(id) {
        if (this.sessionTimers.has(id)) {
            clearInterval(this.sessionTimers.get(id));
            this.sessionTimers.delete(id);
        }
    }

    // Generate a unique pin code in the format "ABC-123" (3 letters, hyphen, 3 numbers)
    generatePinCode() {
        let pinCode;
        do {
            const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
            let firstPart = '';
            for (let i = 0; i < 3; i++) {
                firstPart += letters.charAt(Math.floor(Math.random() * letters.length));
            }
            const secondPart = Math.floor(Math.random() * 900) + 100;
            pinCode = `${firstPart}-${secondPart}`;
        } while (this.sessionsByPinCode.has(pinCode));
        return pinCode;
    }
}

// Create repository instances
const sessionRepository = new ESVPSessionRepository();
const moodSessionRepository = new MoodSessionRepository();

// API Routes

/**
 * @swagger
 * components:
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
 *               $ref: '#/components/schemas/Session'
 *       400:
 *         description: Missing required fields
 */
app.post('/api/sessions', (req, res) => {
    const { name } = req.body;
    if (!name) {
        return res.status(400).json({ error: 'Session name is required' });
    }

    const session = sessionRepository.createSession(name);
    res.json({
        id: session.id,
        name: session.name,
        pinCode: session.pinCode
    });
});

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
app.post('/api/sessions/join', (req, res) => {
    const { pinCode } = req.body;
    if (!pinCode) {
        return res.status(400).json({ error: 'Pin code is required' });
    }

    const session = sessionRepository.findSessionByPinCode(pinCode);
    if (!session) {
        return res.status(404).json({ error: 'Session not found' });
    }

    res.json({
        id: session.id,
        name: session.name
    });
});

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
app.post('/api/sessions/:id/votes', (req, res) => {
    const { id } = req.params;
    const { userId, profile } = req.body;

    if (!id) {
        return res.status(400).json({ error: 'Missing session ID' });
    }

    if (!userId || !profile) {
        return res.status(400).json({ error: 'User ID and profile are required' });
    }

    const session = sessionRepository.addVote(id, userId, profile);
    if (!session) {
        return res.status(404).json({ error: 'Session not found' });
    }

    res.status(200).send();
});

/**
 * @swagger
 * /api/sessions/{id}/results:
 *   get:
 *     summary: Get the results of an ESVP session
 *     tags: [ESVP]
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
 *       400:
 *         description: Missing session ID
 *       404:
 *         description: Session not found
 */
app.get('/api/sessions/:id/results', (req, res) => {
    const { id } = req.params;
    const format = req.query.format || 'json';

    if (!id) {
        return res.status(400).json({ error: 'Missing session ID' });
    }

    const session = sessionRepository.findSessionById(id);
    if (!session) {
        return res.status(404).json({ error: 'Session not found' });
    }

    const results = sessionRepository.getSessionResults(id);
    if (!results) {
        return res.status(404).json({ error: 'Session not found' });
    }

    if (format === 'csv') {
        // Calculate total participants
        const totalParticipants = Object.values(results).reduce((sum, count) => sum + count, 0);

        // Format current date as DD/MM/YYYY and time as HH:mm
        const today = new Date();
        const formattedDate = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
        const formattedTime = `${String(today.getHours()).padStart(2, '0')}:${String(today.getMinutes()).padStart(2, '0')}`;

        // Generate CSV content
        let csvContent = 'Session Title,Date,Time,Total Participants\n';
        csvContent += `${session.name},${formattedDate},${formattedTime},${totalParticipants}\n\n`;
        csvContent += 'Profile,Count\n';
        Object.entries(results).forEach(([profile, count]) => {
            csvContent += `${profile},${count}\n`;
        });

        // Set headers for CSV download
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="esvp_session_${session.name.replace(/[^a-z0-9]/gi, '_')}_${formattedDate.replace(/\//g, '-')}_${formattedTime.replace(/:/g, '-')}.csv"`);
        return res.send(csvContent);
    }

    // Default JSON response
    res.json({
        id: session.id,
        name: session.name,
        results
    });
});

// Mood Swing API Routes

/**
 * @swagger
 * components:
 *   schemas:
 *     MoodSession:
 *       type: object
 *       required:
 *         - id
 *         - name
 *         - pinCode
 *       properties:
 *         id:
 *           type: string
 *           description: The auto-generated UUID of the mood session
 *         name:
 *           type: string
 *           description: The name of the mood session
 *         pinCode:
 *           type: string
 *           description: The unique pin code for joining the mood session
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
 *         results:
 *           type: object
 *           properties:
 *             1:
 *               type: integer
 *               description: Number of votes for level 1
 *             2:
 *               type: integer
 *               description: Number of votes for level 2
 *             3:
 *               type: integer
 *               description: Number of votes for level 3
 *             4:
 *               type: integer
 *               description: Number of votes for level 4
 *             5:
 *               type: integer
 *               description: Number of votes for level 5
 *             6:
 *               type: integer
 *               description: Number of votes for level 6
 *             7:
 *               type: integer
 *               description: Number of votes for level 7
 *             8:
 *               type: integer
 *               description: Number of votes for level 8
 *             9:
 *               type: integer
 *               description: Number of votes for level 9
 *             10:
 *               type: integer
 *               description: Number of votes for level 10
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
 *               $ref: '#/components/schemas/MoodSession'
 *       400:
 *         description: Missing required fields
 */
app.post('/api/mood-swing/sessions', (req, res) => {
    const { name } = req.body;
    if (!name) {
        return res.status(400).json({ error: 'Session name is required' });
    }

    const session = moodSessionRepository.createSession(name);
    res.json({
        id: session.id,
        name: session.name,
        pinCode: session.pinCode
    });
});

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
app.post('/api/mood-swing/sessions/join', (req, res) => {
    const { pinCode } = req.body;
    if (!pinCode) {
        return res.status(400).json({ error: 'Pin code is required' });
    }

    const session = moodSessionRepository.findSessionByPinCode(pinCode);
    if (!session) {
        return res.status(404).json({ error: 'Session not found' });
    }

    res.json({
        id: session.id,
        name: session.name
    });
});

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
app.post('/api/mood-swing/sessions/:id/votes', (req, res) => {
    const { id } = req.params;
    const { userId, level } = req.body;

    if (!id) {
        return res.status(400).json({ error: 'Missing session ID' });
    }

    if (!userId || !level) {
        return res.status(400).json({ error: 'User ID and level are required' });
    }

    // Ensure level is a number between 1 and 10
    const moodLevel = parseInt(level);
    if (isNaN(moodLevel) || moodLevel < 1 || moodLevel > 10) {
        return res.status(400).json({ error: 'Level must be a number between 1 and 10' });
    }

    const session = moodSessionRepository.addVote(id, userId, moodLevel);
    if (!session) {
        return res.status(404).json({ error: 'Session not found' });
    }

    res.status(200).send();
});

/**
 * @swagger
 * /api/mood-swing/sessions/{id}/results:
 *   get:
 *     summary: Get the results of a Mood Swing session
 *     tags: [Mood Swing]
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
 *               $ref: '#/components/schemas/MoodSessionResults'
 *           text/csv:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         description: Missing session ID
 *       404:
 *         description: Session not found
 */
app.get('/api/mood-swing/sessions/:id/results', (req, res) => {
    const { id } = req.params;
    const format = req.query.format || 'json';

    if (!id) {
        return res.status(400).json({ error: 'Missing session ID' });
    }

    const session = moodSessionRepository.findSessionById(id);
    if (!session) {
        return res.status(404).json({ error: 'Session not found' });
    }

    const results = moodSessionRepository.getSessionResults(id);
    if (!results) {
        return res.status(404).json({ error: 'Session not found' });
    }

    if (format === 'csv') {
        // Format current date as DD/MM/YYYY and time as HH:mm
        const today = new Date();
        const formattedDate = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
        const formattedTime = `${String(today.getHours()).padStart(2, '0')}:${String(today.getMinutes()).padStart(2, '0')}`;

        // Generate CSV content
        let csvContent = 'Session Title,Date,Time,Total Participants\n';
        csvContent += `${session.name},${formattedDate},${formattedTime},${results.current.totalVotes}\n\n`;

        // Current results
        csvContent += 'CURRENT RESULTS\n';
        csvContent += 'Mood Level,Count\n';
        // Sort by mood level (1-10)
        Object.keys(results.current.results).sort((a, b) => parseInt(a) - parseInt(b)).forEach(level => {
            csvContent += `${level},${results.current.results[level]}\n`;
        });
        csvContent += `Average Mood,${results.current.averageMood}\n\n`;

        // Historical data
        csvContent += 'HISTORICAL DATA\n';
        csvContent += 'Timestamp,Average Mood,Total Votes';
        // Add columns for each mood level
        for (let i = 1; i <= 10; i++) {
            csvContent += `,Level ${i}`;
        }
        csvContent += '\n';

        // Add data for each snapshot
        results.history.forEach(snapshot => {
            const date = new Date(snapshot.timestamp);
            const snapshotDate = `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
            const snapshotTime = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;

            csvContent += `${snapshotDate} ${snapshotTime},${snapshot.averageMood},${snapshot.totalVotes}`;

            // Add count for each mood level
            for (let i = 1; i <= 10; i++) {
                csvContent += `,${snapshot.results[i] || 0}`;
            }
            csvContent += '\n';
        });

        // Set headers for CSV download
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="mood_swing_session_${session.name.replace(/[^a-z0-9]/gi, '_')}_${formattedDate.replace(/\//g, '-')}_${formattedTime.replace(/:/g, '-')}.csv"`);
        return res.send(csvContent);
    }

    // Default JSON response
    res.json({
        id: session.id,
        name: session.name,
        current: results.current,
        history: results.history
    });
});

// Add the /json/kotlinx-serialization endpoint for compatibility
app.get('/json/kotlinx-serialization', (req, res) => {
    res.json({ hello: 'world' });
});

/**
 * @swagger
 * /api/translations/{lang}:
 *   get:
 *     summary: Get translation files (en.json or fr.json)
 *     tags: [Translations]
 *     parameters:
 *       - in: path
 *         name: lang
 *         schema:
 *           type: string
 *           enum: [en, fr]
 *         required: true
 *         description: Language code (en or fr)
 *     responses:
 *       200:
 *         description: Translation file retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       404:
 *         description: Translation file not found
 */
app.get('/api/translations/:lang', (req, res) => {
    const { lang } = req.params;

    if (lang !== 'en' && lang !== 'fr') {
        return res.status(404).json({ error: 'Translation file not found' });
    }

    res.sendFile(path.join(ANCIENS_ECRANS, 'i18n', `${lang}.json`));
});

// Anciens écrans, servis jusqu'à la migration de chaque outil dans site/
app.get(['/esvp-live', '/esvp-live.html'], (req, res) => {
    res.sendFile(path.join(ANCIENS_ECRANS, 'esvp-live.html'));
});

app.get(['/mood-swing', '/mood-swing.html'], (req, res) => {
    res.sendFile(path.join(ANCIENS_ECRANS, 'mood-swing.html'));
});

// Toute autre page renvoie à l'accueil (dont l'ancienne adresse /home.html)
app.get('*', (req, res) => {
    res.redirect('/');
});
