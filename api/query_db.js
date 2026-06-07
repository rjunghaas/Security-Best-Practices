const { Pool, Client} = require('pg');
const { dbHost, dbName, port, readUserName, readPassword, writeUserName, writePassword } = require('./vars');

const pool = new Pool({
    user: readUserName,
    host: dbHost,
    database: dbName,
    password: readPassword,
    port: port
});

const authPool = new Pool({
    user: writeUserName,
    host: dbHost,
    database: dbName,
    password: writePassword,
    port: port
});

async function getUserByUsername(username) {
    const queryText = 'SELECT * FROM football_schema.auth WHERE username = $1;';
    try {
        const res = await pool.query(queryText, [username]);
        return res.rows[0] ?? null;
    } catch (err) {
        console.error(err);
        return null;
    }
}

async function dataQuery(data) {
    const queryText = 'SELECT * FROM football_schema.football_data WHERE teamname ILIKE $1;';

    try {
        const res = await pool.query(queryText, ['%' + data + '%']);
        return(res);
    } catch (err) {
        console.error(err);
    } 
}

module.exports = { dataQuery, pool, authPool , getUserByUsername }