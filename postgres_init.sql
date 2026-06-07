--REFERENCE:  https://www.crunchydata.com/blog/safer-application-users-in-postgres

--CREATE READ-ONLY USER
CREATE USER reader with PASSWORD 'mypass';

--CREATE WRITE USER
CREATE USER writer with PASSWORD 'mypass';

--CREATE ADMIN USER
CREATE USER remote WITH PASSWORD 'mypass' SUPERUSER;

--SETUP DATABASE
DROP DATABASE IF EXISTS football_db;
CREATE DATABASE football_db;
