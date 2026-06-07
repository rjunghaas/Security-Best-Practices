import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export function RegisterPage() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const registerUrl = 'https://localhost:8000/auth/register';
    const csrfUrl = 'https://localhost:8000/auth/csrf-token';
    const navigate = useNavigate();
    const[registerError, setRegisterError] = useState('');
    const [ csrfToken, setCsrfToken ] = useState('');

    useEffect(() => {
        fetch(csrfUrl, { credentials: 'include' })
            .then((response) => response.json())
            .then((data) => setCsrfToken(data.csrfToken));
    }, []);

    function handleRegister(e) {
        e.preventDefault();
        
        if(username && password && password === confirmPassword) {
            fetch(registerUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-csrf-token': csrfToken
                },
                body: JSON.stringify({ username, password }),
                credentials: 'include'
            })
            .then((response) =>  {
                if(response.ok) {
                    setRegisterError('');
                    navigate('/login');
                } else {
                    setRegisterError('Username already taken.');
                }
            })
            .catch((err) => console.log(err))
        } else if (password !== confirmPassword) {
            setRegisterError('Passwords do not match.');
        }

    }

    return (
        <div>
            <h2>Create Account</h2>
            <form onSubmit={handleRegister}>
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
                <div>
                    <input
                        type="password"
                        placeholder="Confirm Password"
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                    />
                </div>
                <br />
                <input type="submit" value="Create Account" />
                <br />
                <div>{ registerError !== '' ? registerError : null }</div>
            </form>
        </div>
    );
}
