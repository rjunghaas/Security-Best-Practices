module.exports = { initDb }

const { Pool, Client } = require('pg');
const argon2 = require('argon2');
const { dbHost, dbName, port, adminUserName, adminPassword } = require('./vars');
const request = require('request');

const FOTMOB_LEAGUE_ID = 77;
const FOTMOB_SEASON_ID = 15338; // World Cup 2022
const FOTMOB_STATS_BASE = `https://data.fotmob.com/stats/${FOTMOB_LEAGUE_ID}/season/${FOTMOB_SEASON_ID}`;
const FOTMOB_HEADERS    = { 'User-Agent': 'Mozilla/5.0' };

// FotMob's match-level and league endpoints are inaccessible (403/404) for
// this tournament via the unofficial API. Since World Cup 2022 is fixed
// historical data, extra-time games are hardcoded here instead.
// Each entry is the number of matches that went to extra time for that team.
// (Each ET match adds 30 extra minutes to the denominator.)
const EXTRA_TIME_GAMES = {
    'Argentina':  2, // QF vs Netherlands, Final vs France
    'France':     1, // Final vs Argentina
    'Croatia':    2, // R16 vs Japan, QF vs Brazil
    'Japan':      1, // R16 vs Croatia
    'Morocco':    1, // R16 vs Spain
    'Spain':      1, // R16 vs Morocco
    'Brazil':     1, // QF vs Croatia
    'Netherlands': 1, // QF vs Argentina
};

const TEAM_STAT_SLUGS = {
    goalsFor:     'goals_team_match',
    goalsAgainst: 'goals_conceded_team_match',
    xgFor:        'expected_goals_team',
    xgAgainst:    'expected_goals_conceded_team',
    xgDiff:       '_xg_diff_team',
};

const client = new Client({
    user: adminUserName,
    host: dbHost,
    database: dbName,
    password: adminPassword,
    port: port,
});

async function insertAuthData(data, tableName) {
    await client.query(
        `INSERT INTO football_schema.${tableName} (id, username, password) VALUES (${data[0]}, ${data[1]}, ${data[2]})`
    );
}

async function insertFootballData(data, tableName) {
    return new Promise((resolve, reject) =>
        client.query(
            `INSERT INTO football_schema.${tableName} (id, teamName, goalsFor, goalsAgainst, xgFor, xgAgainst, xgDiff, xgDiffPerNinety) VALUES (${data[0]}, ${data[1]}, ${data[2]}, ${data[3]}, ${data[4]}, ${data[5]}, ${data[6]}, ${data[7]})`,
            (err, result) => (err ? reject(err) : resolve(result))
        )
    );
}


function fetchJson(url) {
    return new Promise((resolve, reject) => {
        request(
            { url, json: true, gzip: true, headers: FOTMOB_HEADERS },
            (err, res, body) => {
                if (err) return reject(err);
                if (res.statusCode !== 200)
                    return reject(new Error(`HTTP ${res.statusCode} — ${url}`));
                resolve(body);
            }
        );
    });
}

function fetchFotmobTeamStat(statSlug) {
    return fetchJson(`${FOTMOB_STATS_BASE}/${statSlug}.json`).then((body) => {
        const rows = body?.TopLists?.[0]?.StatList;
        if (!rows) throw new Error(`FotMob ${statSlug}: missing StatList`);
        return rows;
    });
}

function indexByTeamId(rows) {
    return rows.reduce((acc, row) => {
        acc[row.TeamId] = row;
        return acc;
    }, {});
}

// Returns total minutes played by a team across the tournament.
// Regulation matches count as 90 min; extra-time matches count as 120 min.
// The extra-time game count comes from EXTRA_TIME_GAMES (hardcoded above).
function totalMinutesForTeam(teamName, matchesPlayed) {
    // Strip the SQL-quoting added in scrapeData (e.g. "'Argentina'" → "Argentina")
    const name = teamName.replace(/^'|'$/g, '');
    const etGames = EXTRA_TIME_GAMES[name] ?? 0;
    const regularGames = matchesPlayed - etGames;
    return (regularGames * 90) + (etGames * 120);
}

async function scrapeData() {
    const [
        goalsForRows,
        goalsAgainstRows,
        xgForRows,
        xgAgainstRows,
        xgDiffRows,
    ] = await Promise.all([
        fetchFotmobTeamStat(TEAM_STAT_SLUGS.goalsFor),
        fetchFotmobTeamStat(TEAM_STAT_SLUGS.goalsAgainst),
        fetchFotmobTeamStat(TEAM_STAT_SLUGS.xgFor),
        fetchFotmobTeamStat(TEAM_STAT_SLUGS.xgAgainst),
        fetchFotmobTeamStat(TEAM_STAT_SLUGS.xgDiff),
    ]);

    const goalsAgainstByTeam = indexByTeamId(goalsAgainstRows);
    const xgForByTeam        = indexByTeamId(xgForRows);
    const xgAgainstByTeam    = indexByTeamId(xgAgainstRows);
    const xgDiffByTeam       = indexByTeamId(xgDiffRows);

    const data = [];
    let id = 0;

    for (const row of goalsForRows) {
        const teamId   = row.TeamId;
        const teamName = `'${row.ParticipantName.replace(/'/g, "''")}'`;

        // SubStatValue holds tournament totals for per-match stats.
        const goalsFor     = goalsForRows.find((r) => r.TeamId === teamId)?.SubStatValue ?? '';
        const goalsAgainst = goalsAgainstByTeam[teamId]?.SubStatValue ?? '';
        // StatValue holds tournament totals for xG stats.
        const xgFor      = xgForByTeam[teamId]?.StatValue ?? '';
        const xgAgainst  = xgAgainstByTeam[teamId]?.StatValue ?? '';
        const xgDiff     = xgDiffByTeam[teamId]?.StatValue ?? '';

        // Sum actual minutes played, adding 30 min for each extra-time game.
        const matchesPlayed = row.MatchesPlayed || xgDiffByTeam[teamId]?.MatchesPlayed || 0;
        const totalMinutes  = totalMinutesForTeam(teamName, matchesPlayed);

        const xgDiffPerNinety =
            totalMinutes > 0
                ? ((Number(xgDiff) / totalMinutes) * 90).toFixed(2)
                : '';

        data.push([
            parseInt(id, 10),
            teamName,
            String(goalsFor),
            String(goalsAgainst),
            String(xgFor),
            String(xgAgainst),
            String(xgDiff),
            String(xgDiffPerNinety),
        ]);
        id++;
    }

    return data;
}

async function initDb() {
    // Connect to DB
    await client.connect(function(err) {
        if (err) throw err;
    });

    // Create schema and grant access to both users
    await client.query('CREATE SCHEMA IF NOT EXISTS football_schema;');
    await client.query('GRANT USAGE ON SCHEMA football_schema TO reader;');
    await client.query('GRANT USAGE ON SCHEMA football_schema TO writer;');

    // Create auth table and grant access
    await client.query('CREATE TABLE IF NOT EXISTS football_schema.auth (id INT, username VARCHAR(30), password VARCHAR(255));');
    await client.query('GRANT SELECT ON TABLE football_schema.auth TO reader;');
    await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON football_schema.auth TO writer;');

    // Create session table
    await client.query(`
        CREATE TABLE IF NOT EXISTS session (
        "sid" varchar NOT NULL COLLATE "default",
        "sess" json NOT NULL,
        "expire" timestamp(6) NOT NULL,
        CONSTRAINT "session_pkey" PRIMARY KEY ("sid") NOT DEFERRABLE INITIALLY IMMEDIATE
    ) WITH (OIDS=FALSE);
    `);
    await client.query(`
        CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON session ("expire");
    `);
    await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE session TO writer;');

    // Create football_data table and grant access
    await client.query('CREATE TABLE IF NOT EXISTS football_schema.football_data (id INT, teamName VARCHAR(30), goalsFor VARCHAR(30), goalsAgainst VARCHAR(30), xgFor VARCHAR(30), xgAgainst VARCHAR(30), xgDiff VARCHAR(30), xgDiffPerNinety VARCHAR(30));');
    await client.query('GRANT SELECT ON TABLE football_schema.football_data TO reader;');
    await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON football_schema.football_data TO writer;');

    // Wipe existing data before reloading
    await client.query('TRUNCATE football_schema.football_data;');

    // Seed auth table
    //const hash_password = await argon2.hash('anotherPass', { type: argon2.argon2id });
    await insertAuthData(["1", "'rjung'", `'${hash_password}'`], 'auth');

    // Scrape and insert football data
    const data = scrapeData();
    data.then((res, err) => {
        var promList = [];
        for (var i = 0; i < res.length; i++) {
            var p = insertFootballData(res[i], 'football_data');
            promList.push(p);
        }
        return promList;
    }).then((promList, error) => {
        Promise.allSettled(promList).then(() => {
            client.query('SELECT * FROM football_schema.football_data;').then((fbData) => {
                //console.log(fbData.rows);
            }).then((res, err) => {
                client.end();
                console.log('connection terminated');
            });
        });
    });
}
