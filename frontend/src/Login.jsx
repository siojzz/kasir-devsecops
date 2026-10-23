
import { useState } from 'react'
import './Login.css'

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()

    const newErrors = {}
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    if (!email.trim()) {
      newErrors.email = 'Email wajib diisi'
    } else if (!emailRegex.test(email.trim())) {
      newErrors.email = 'Format email tidak valid'
    }

    if (!password) {
      newErrors.password = 'Password wajib diisi'
    } else if (new TextEncoder().encode(password).length > 72) {
      newErrors.password = 'Password maksimal 72 byte'
    }

    setErrors(newErrors)
    setMessage('')

    if (Object.keys(newErrors).length === 0) {
      setMessage('Form valid. Login belum terhubung ke server.')
    }
  }

  return (
    <div className="login-page">
      <div className="login-box">
        <h2>Aplikasi Kasir</h2>
        <p>Silakan masuk menggunakan akun Anda.</p>

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              placeholder="Masukkan email"
              autoComplete="username"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setErrors((prev) => ({ ...prev, email: '' }))
                setMessage('')
              }}
            />
            {errors.email && (
              <span className="error">{errors.email}</span>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              placeholder="Masukkan password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setErrors((prev) => ({ ...prev, password: '' }))
                setMessage('')
              }}
            />
            {errors.password && (
              <span className="error">{errors.password}</span>
            )}
          </div>

          <button type="submit">Masuk</button>

          {message && <p className="message">{message}</p>}
        </form>

        <div className="footer-text">Admin dan Kasir</div>
      </div>
    </div>
  )
}

export default Login
