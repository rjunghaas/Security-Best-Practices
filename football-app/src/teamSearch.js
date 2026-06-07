import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const TEAM_SEARCH_URL = 'https://localhost:8000/getTeam?text=';
const DATA_FETCH_URL = 'https://localhost:8000/getTeamData';
const LOGOUT_URL = 'https://localhost:8000/auth/logout';
const csrfUrl = 'https://localhost:8000/auth/csrf-token';

export function TeamSearch({ setIsAuthenticated }) {
    const [teamName, getTeamName] = useState('');
    const [teamData, getTeamData] = useState('');
    const [inputError, setInputError] = useState('');
    const [ csrfToken, setCsrfToken ] = useState('');

    useEffect(() => {
        fetch(csrfUrl, { credentials: 'include' })
            .then((response) => response.json())
            .then((data) => setCsrfToken(data.csrfToken));
    }, []);

    function validateStr(str) {
        var errors = '';
        const regex = new RegExp(/^[A-Za-z]+$/);

        if (str.length > 15) {
            errors = 'Input exceeds maximum length';
        }
        if (!regex.test(str)) {
            errors = 'Special characters not allowed';
        }
        return errors;
    }
    
    function setTeamName(searchText) {
        var str = searchText;
        let url = TEAM_SEARCH_URL + str;

        // FE validation on str
        var error = validateStr(str);

        // If error exists, do not fetch; show error instead
        if(error === '') {
            setInputError(error);
            fetch(url, {
                mode: 'cors',
                method: "GET",
                headers: {
                    'Content-Type': 'application/json',
                    'X-PINGOTHER': 'pingpong'
                },
                credentials: 'include'
            })
            .then((response) => response.json())
            .then((data) => {
                getTeamName(data.message);
            })
            .catch((error) => console.log(error));
        } else {
            setInputError(error);
        }
    }

    const navigate = useNavigate();

    function handleLogout() {
        fetch(LOGOUT_URL, {
            method: 'POST',
            credentials: 'include'
        })
        .then((response) => {
            if (response.ok) {
                setIsAuthenticated(false);
                navigate('/login');
            }
        })
        .catch((err) => console.log(err));
    }

    function fetchTeamData(teamName) {
        var postBody = JSON.stringify({searchText: teamName});

        fetch(DATA_FETCH_URL, {
            mode: 'cors',
            method: 'POST',
            body: postBody,
            headers: {
                'Content-Type': 'application/json',
                'X-PINGOTHER': 'pingpong',
                'x-csrf-token': csrfToken
            },
            credentials: 'include'
        })
        .then((response) => response.json())
        .then((data) => {
            var result = {
                teamname: data.teamname,
                goalsfor: data.goalsfor, 
                goalsagainst: data.goalsagainst, 
                xgfor: data.xgfor, 
                xgagainst: data.xgagainst, 
                xgdiff: data.xgdiff, 
                xgdiffperninety: data.xgdiffperninety
            }

            var resStr = JSON.stringify(result);
            getTeamData(resStr);
        })
        .catch((error) => console.log(error));
    }

    return(
        <div>
            <input type="button" value="Logout" onClick={handleLogout} />
            <br/>
            <br/>
            <input placeholder="Enter Team's Name" onChange={e => { setTeamName(e.target.value) }} />
            <br/>
            <h3>{teamName}</h3>
            <div>{ inputError !== '' ? inputError : null }</div>
            <br/>
            <input type="submit" value="Submit" onClick={ () => fetchTeamData(teamName) } />
            <br/>
            <div>
                <h3>Goals For: { teamData !== '' ? JSON.parse(teamData).goalsfor : '0.0' }</h3>
                <h3>Goals Against: { teamData !== '' ? JSON.parse(teamData).goalsagainst : '0.0' }</h3>
                <h3>Xg For: { teamData !== '' ? JSON.parse(teamData).xgfor : '0.0' }</h3>
                <h3>Xg Against: { teamData !== '' ? JSON.parse(teamData).xgagainst : '0.0' }</h3>
                <h3>Xg Difference: { teamData !== '' ? JSON.parse(teamData).xgdiff : '0.0' }</h3>
                <h3>XG Diff Per 90 Mins: { teamData !== '' ? JSON.parse(teamData).xgdiffperninety : '0.0' }</h3>
            </div>
        </div>
    )
}