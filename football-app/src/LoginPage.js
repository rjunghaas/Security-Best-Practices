import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export function LoginPage({ setIsAuthenticated }) {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const loginUrl = 'https://localhost:8000/auth/login';
    const csrfUrl = 'https://localhost:8000/auth/csrf-token';
    const navigate = useNavigate();
    const [loginError, setLoginError] = useState('');
    const [ csrfToken, setCsrfToken ] = useState('');

    useEffect(() => {
        fetch(csrfUrl, { credentials: 'include' })
            .then((response) => response.json())
            .then((data) => setCsrfToken(data.csrfToken));
    }, []);

    function handleLogin(e) {
        e.preventDefault();

        if(username && password) {
            fetch(loginUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-csrf-token': csrfToken
                },
                body: JSON.stringify({ username, password}),
                credentials: 'include'
            })
            .then((response) => {
                if(response.ok) {
                    setIsAuthenticated(true);
                    setLoginError('');
                    navigate('/');
                } else {
                    setLoginError('Incorrect username or password.');
                }
            })
            .catch((err) => console.log(err))
        }
    }

    return (
        <div>
            <h2>Login</h2>
            <form onSubmit={handleLogin}>
                <div>
                    <input
                        type="text"
                        placeholder="Username"
                        value={username}
                        onChange={e => setUsername(e.target.value)}
                    />
                </div>
                <br />
                <div>
                    <input
                        type="password"
                        placeholder="Password"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                    />
                </div>
                <br />
                <input type="submit" value="Login" />
                <br />
                <div>{ loginError !== '' ? loginError : null }</div>
            </form>
        </div>
    );
}
