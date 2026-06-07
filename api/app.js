// Require modules
const cors = require('cors');
const express = require('express');
const initDb = require('./init_db');
const queryDb = require('./query_db');
const fs = require('fs');
const https = require('https');
const bodyParser = require('body-parser');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const { body, query, validationResult } = require('express-validator');

// HTTPS Security
const key = fs.readFileSync('./security/key.pem');
const cert = fs.readFileSync('./security/cert.pem');

// Routers for Passport
var indexRouter = require('./index');
var { router: authRouter, isAuthenticated } = require('./auth');
const { sessionSecret, csrfSecret } = require('./vars');
const { pool, authPool } = require('./query_db');
const passport = require('passport');

passport.serializeUser(function(user, cb){
    process.nextTick(function() {
        cb(null, {id: user.id, username: user.username });
    });
});

passport.deserializeUser(function(user, cb) {
    process.nextTick(function() {
        return(cb(null, user));
    });
});

const { doubleCsrf } = require("csrf-csrf");
const { generateToken, doubleCsrfProtection, invalidCsrfTokenError } = doubleCsrf({
    getSecret: () => csrfSecret,
    getSessionIdentifier: (req) => req.session.id,
});

(async function main() {
    // Initialize database
    await initDb.initDb();

    // Express and Body-Parser Initialization
    //var jsonParser = bodyParser.json();
    const app = express();
    const port = 8000;
    app.use(bodyParser.json());
    

    // Enable CORS
    var corsOptions = {
        origin: 'http://localhost:3000',
        methods: ['GET', 'POST', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'X-PINGOTHER', 'x-csrf-token'],
        credentials: true,
        maxAge: 86400
    };
    app.use(cors(corsOptions));
    app.options('*', cors(corsOptions));

    // Enable HTTPS
    const server = https.createServer({key: key, cert: cert}, app);
    server.listen(port, () => {
        console.log('listen port 8000');
    })

    app.use(session({
        secret: sessionSecret,
        resave: false,
        saveUninitialized: false,
        store: new pgSession({
            pool: authPool,
            tableName: 'session'
        }),
        cookie: {
            httpOnly: true,
            secure: true,
            sameSite: 'strict'
        }
    }));
    app.use(passport.authenticate('session'));

    app.use('/', indexRouter);
    app.use('/', authRouter);

    app.get('/hello_world', (req, res) => {
        res.send('Hello World');
    })

    app.get("/auth/csrf-token", (req, res) => {
        const csrfToken = generateToken(req, res);
        res.json({ csrfToken });
    })
    app.use(doubleCsrfProtection);

    // Query Database
    app.get('/getTeam', query('text').notEmpty().isLength({ max: 15 }).isAlpha(), isAuthenticated, async(req, res) => {
        const queryData = new URL(req.url, `https://${req.headers.host}`).searchParams;
        const text = queryData.get('text');
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(422).json({ message: 'Invalid input' });
        }

        if (text) {
            queryDb.dataQuery(text).then((result) => {
                if(result.rows.length > 0) {
                    res.json({ message: result.rows[0]['teamname'] });
                } else {
                    res.json({ message: 'No team found' });
                }
            })
        } else {
            res.json({ message: 'No team found' });
        }
    })

    app.post('/getTeamData', isAuthenticated, body('searchText').notEmpty().isLength({ max: 15 }).isAlpha(), async(req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(422).json({ message: 'Invalid input' });
        }

        var text = req.body.searchText;
        queryDb.dataQuery(text).then((result) => {
            if(result.rows.length > 0) {
                res.json(result.rows[0]);
            } else {
                res.json({});
            }
        })
    })

    app.use((err, req, res, next) => {
        if (err === invalidCsrfTokenError) {
            return res.status(403).json({ message: 'Invalid CSRF token' });
        }
        next(err);
    });
})();


