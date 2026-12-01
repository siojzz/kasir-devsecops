
import { useState } from 'react'
import './Login.css'

function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()

    const newErrors = {}
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

   if (!email.trim()) {
    newErrors.email = 'Email wajib diisi'
    } else if (new TextEncoder().encode(email.trim()).length > 254) {
   newErrors.email = 'Email maksimal 254 byte'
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

    if (Object.keys(newErrors).length > 0) return

    setLoading(true)

    try {
      // Mengambil token CSRF sebelum login.
      const csrfResponse = await fetch('/api/auth/csrf', {
        credentials: 'same-origin'
      })

      const csrfData = await csrfResponse.json()

      if (!csrfResponse.ok || !csrfData.csrfToken) {
        throw new Error('Gagal mendapatkan token keamanan')
      }

      // Mengirim data login ke backend.
      const loginResponse = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfData.csrfToken
        },
        body: JSON.stringify({
          email: email.trim(),
          password
        })
      })

      const loginData = await loginResponse.json()

      if (!loginResponse.ok) {
        setMessage(loginData.message || 'Login gagal')
        return
      }

      setPassword('')
      onLogin(loginData.user, loginData.csrfToken)
    } catch (error) {
      setMessage(
        error.message || 'Tidak dapat terhubung ke server'
      )
    } finally {
      setLoading(false)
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
              maxLength={254}
              placeholder="Masukkan email"
              autoComplete="username"
              value={email}
              disabled={loading}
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
              maxLength={72}
              placeholder="Masukkan password"
              autoComplete="current-password"
              value={password}
              disabled={loading}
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

          <button type="submit" disabled={loading}>
            {loading ? 'Memproses...' : 'Masuk'}
          </button>

          {message && <p className="message">{message}</p>}
        </form>

        <div className="footer-text">Admin dan Kasir</div>
      </div>
    </div>
  )
}

export default Login
