import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../api/request.js'
import './CashierAccounts.css'

const emptyForm = { name: '', email: '', password: '' }

export default function CashierAccountsLive({ csrfToken }) {
  const [accounts, setAccounts] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const refresh = useCallback(async (signal) => {
    const result = await apiRequest('/api/admin/cashiers', { signal })
    setAccounts(result.accounts)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    refresh(controller.signal).catch((err) => {
      if (!controller.signal.aborted) setError(err.message)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [refresh])

  function cancelForm() {
    setShowForm(false)
    setEditingId(null)
    setForm(emptyForm)
    setError('')
  }

  function startAdd() {
    setEditingId(null)
    setForm(emptyForm)
    setError('')
    setMessage('')
    setShowForm(true)
  }

  function startEdit(account) {
    setEditingId(account.id)
    setForm({ name: account.name, email: account.email, password: '' })
    setError('')
    setMessage('')
    setShowForm(true)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    const name = form.name.trim()
    const email = form.email.trim().toLowerCase()
    if (name.length < 2 || !email || (editingId === null && new TextEncoder().encode(form.password).length > 72)) {
      setError('Periksa nama, email, dan panjang password (maksimal 72 byte).')
      return
    }
    if (editingId === null && form.password.length < 8) {
      setError('Password minimal 8 karakter.')
      return
    }
    setSaving(true)
    try {
      await apiRequest(editingId === null ? '/api/admin/cashiers' : `/api/admin/cashiers/${editingId}`, {
        method: editingId === null ? 'POST' : 'PATCH',
        csrfToken,
        body: editingId === null ? { name, email, password: form.password } : { name, email },
      })
      cancelForm()
      await refresh()
      setMessage(editingId === null ? 'Akun Kasir berhasil ditambahkan.' : 'Akun Kasir berhasil diubah.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function changeStatus(account) {
    const isActive = !account.isActive
    if (!window.confirm(`${isActive ? 'Aktifkan' : 'Nonaktifkan'} akun ${account.name}?`)) return
    setError('')
    setMessage('')
    setSaving(true)
    try {
      await apiRequest(`/api/admin/cashiers/${account.id}/status`, {
        method: 'PATCH', csrfToken, body: { isActive },
      })
      await refresh()
      setMessage(`Akun ${account.name} berhasil ${isActive ? 'diaktifkan' : 'dinonaktifkan'}.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="cashier-page">
      <header className="cashier-header">
        <div><h1>Pengelolaan Akun Kasir</h1><p>Kelola akun pengguna dengan peran Kasir.</p></div>
        <button type="button" className="cashier-primary" onClick={startAdd} disabled={saving}>Tambah Kasir</button>
      </header>
      {error && <p className="cashier-error" role="alert">{error}</p>}
      {message && <p className="cashier-message" role="status">{message}</p>}
      {showForm && (
        <form className="cashier-form" onSubmit={handleSubmit}>
          <h2>{editingId === null ? 'Tambah Akun Kasir' : 'Edit Akun Kasir'}</h2>
          <div className="cashier-field">
            <label htmlFor="cashier-name">Nama Kasir</label>
            <input id="cashier-name" type="text" required minLength={2} maxLength={100} value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
          </div>
          <div className="cashier-field">
            <label htmlFor="cashier-email">Email</label>
            <input id="cashier-email" type="email" required maxLength={120} value={form.email}
              onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} />
          </div>
          {editingId === null && (
            <div className="cashier-field">
              <label htmlFor="cashier-password">Password</label>
              <input id="cashier-password" type="password" autoComplete="new-password" required minLength={8}
                value={form.password}
                onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} />
              <small>Minimal 8 karakter dan maksimal 72 byte UTF-8.</small>
            </div>
          )}
          <div className="cashier-form-actions">
            <button type="submit" className="cashier-primary" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
            <button type="button" className="cashier-secondary" onClick={cancelForm} disabled={saving}>Batal</button>
          </div>
        </form>
      )}
      <section className="cashier-list">
        <h2>Daftar Akun Kasir</h2>
        <div className="cashier-table-wrap">
          <table className="cashier-table">
            <thead><tr><th>Nama</th><th>Email</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan="5">Memuat akun...</td></tr> : accounts.length === 0 ? (
                <tr><td colSpan="5" className="cashier-empty">Belum ada akun Kasir.</td></tr>
              ) : accounts.map((account) => (
                <tr key={account.id}>
                  <td>{account.name}</td><td>{account.email}</td><td>Kasir</td>
                  <td><span className={`cashier-status ${account.isActive ? 'active' : 'inactive'}`}>
                    {account.isActive ? 'Aktif' : 'Nonaktif'}
                  </span></td>
                  <td><div className="cashier-actions">
                    <button type="button" onClick={() => startEdit(account)} disabled={saving}>Edit</button>
                    <button type="button" className={account.isActive ? 'cashier-deactivate' : ''}
                      onClick={() => changeStatus(account)} disabled={saving}>
                      {account.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  )
}
