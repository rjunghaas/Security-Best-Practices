var express = require('express');
const argon2 = require('argon2');
const passport = require('passport');
const LocalStrategy = require('passport-local');
const { authPool, getUserByUsername } = require('./query_db');
const { body, validationResult } = require('express-validator');

function isAuthenticated(req, res, next) {
    if(req.isAuthenticated()) {
        return next();
    }
    res.status(401).json({ message: 'Unauthorized' });
}

passport.use(new LocalStrategy(async function verify(username, password, cb) {
    try {
        const result = await getUserByUsername(username);
        if(!result){
            return cb(null, false, { message: 'Incorrect username or password.' });
        }

        const validPassword = await argon2.verify(result.password, password);
        if(!validPassword) {
            return cb(null, false, { message: 'Incorrect username or password. '});
        }

        return cb(null, result);
    } catch (err) {
        return cb(err);
    }
}));

var router = express.Router();

router.post('/auth/login', 
    body('username').notEmpty().isLength({ max: 30 }),
    body('password').notEmpty().isLength({ max: 30 }),
    function(req, res, next) {
        const errors = validationResult(req);
        if(!errors.isEmpty()) {
            return res.status(422).json( { message: 'Invalid input' });
        }
        next();
    },
    passport.authenticate('local', { failureMessage: true }),
    function(req, res) {
        res.status(200).json({ message: 'Login successful' });
    },
    function(err, req, res, next) {
        res.status(401).json({ message: 'Incorrect username or password' });
    }
);

router.post('/auth/logout', isAuthenticated, function(req, res, next) {
    req.logout(function(err) {
        if(err) {
            return next(err);
        }
        req.session.destroy(function(err) {
            if (err) {
                return next(err);
            }
            res.status(200).json({ message: 'Logged Out' });
        });
    });
});

router.post('/auth/register', body('username').notEmpty().isLength({ max: 30 }).isAlphanumeric(), body('password').notEmpty().isLength({ min: 8 }), async function(req, res, next) {
    const errors = validationResult(req);
    if(!errors.isEmpty()) {
        return res.status(422).json({ message: 'Invalid input' });
    }

    try {
        const { username, password } = req.body;

        const existing = await getUserByUsername(username);
        if(existing) {
            return res.status(409).json({ message: 'Username already taken.' });
        }

        const hash = await argon2.hash(password, { type: argon2.argon2id });

        await authPool.query('INSERT INTO football_schema.auth (username, password) VALUES ($1, $2)', [username, hash]);
        res.status(201).json({ message: 'Account created. '});
    } catch(err) {
        next(err);
    }
});

router.get('/auth/status', function(req, res, next) {
    if(req.isAuthenticated()) {
        res.status(200).json({ message: 'User logged in. '});
    } else {
        res.status(401).json({ message: 'User not logged in. '});
    }
})

module.exports = { router, isAuthenticated };