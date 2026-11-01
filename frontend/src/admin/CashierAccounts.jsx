
import { useState } from "react";
import "./CashierAccounts.css";

const emptyForm = {
  name: "",
  email: "",
  password: "",
};

export default function CashierAccounts({ accounts, setAccounts }) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function startAdd() {
    setForm(emptyForm);
    setEditingId(null);
    setError("");
    setMessage("");
    setShowForm(true);
  }

  function startEdit(account) {
    setForm({
      name: account.name,
      email: account.email,
      password: "",
    });

    setEditingId(account.id);
    setError("");
    setMessage("");
    setShowForm(true);
  }

  function cancelForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  }

  function handleSubmit(event) {
    event.preventDefault();

    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();

    if (name.length < 2) {
      setError("Nama kasir minimal 2 karakter.");
      return;
    }

    const emailExists = accounts.some(
      (account) =>
        account.email.toLowerCase() === email &&
        account.id !== editingId
    );

    if (emailExists) {
      setError("Email sudah digunakan oleh akun lain.");
      return;
    }

    if (editingId === null) {
      if (form.password.length < 8) {
        setError("Password minimal 8 karakter.");
        return;
      }

      if (new TextEncoder().encode(form.password).length > 72) {
        setError("Password maksimal 72 byte UTF-8.");
        return;
      }

      setAccounts((current) => {
        const nextId =
          Math.max(0, ...current.map((account) => account.id)) + 1;

        return [
          ...current,
          {
            id: nextId,
            name,
            email,
            isActive: true,
          },
        ];
      });

      setMessage("Data contoh akun kasir berhasil ditambahkan.");
    } else {
      setAccounts((current) =>
        current.map((account) =>
          account.id === editingId
            ? { ...account, name, email }
            : account
        )
      );

      setMessage("Data contoh akun kasir berhasil diubah.");
    }

    cancelForm();
  }

  function deactivateAccount(account) {
    if (!account.isActive) return;

    const confirmed = window.confirm(
      `Nonaktifkan akun ${account.name}?`
    );

    if (!confirmed) return;

    setAccounts((current) =>
      current.map((item) =>
        item.id === account.id
          ? { ...item, isActive: false }
          : item
      )
    );

    if (editingId === account.id) {
      cancelForm();
    }

    setMessage(`Akun ${account.name} dinonaktifkan pada data contoh.`);
  }

  return (
    <section className="cashier-page">
      <header className="cashier-header">
        <div>
          <h1>Pengelolaan Akun Kasir</h1>
          <p>Kelola akun pengguna dengan peran Kasir.</p>
        </div>

        <button
          type="button"
          className="cashier-primary"
          onClick={startAdd}
        >
          Tambah Kasir
        </button>
      </header>

      <p className="cashier-demo-note">
        Mode frontend: perubahan hanya berlaku pada tampilan
        sementara dan belum tersimpan di database.
      </p>

      {message && (
        <p className="cashier-message" role="status">
          {message}
        </p>
      )}

      {showForm && (
        <form className="cashier-form" onSubmit={handleSubmit}>
          <h2>
            {editingId === null
              ? "Tambah Akun Kasir"
              : "Edit Akun Kasir"}
          </h2>

          <div className="cashier-field">
            <label htmlFor="cashier-name">Nama Kasir</label>
            <input
              id="cashier-name"
              type="text"
              maxLength={100}
              value={form.name}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
              placeholder="Masukkan nama kasir"
              required
            />
          </div>

          <div className="cashier-field">
            <label htmlFor="cashier-email">Email</label>
            <input
              id="cashier-email"
              type="email"
              maxLength={120}
              value={form.email}
              onChange={(event) =>
                setForm({ ...form, email: event.target.value })
              }
              placeholder="contoh@email.com"
              required
            />
          </div>

          {editingId === null && (
            <div className="cashier-field">
              <label htmlFor="cashier-password">
                Password
              </label>
              <input
                id="cashier-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={form.password}
                onChange={(event) =>
                  setForm({
                    ...form,
                    password: event.target.value,
                  })
                }
                placeholder="Minimal 8 karakter"
                required
              />
              <small>
                Gunakan password contoh. Password tidak disimpan
                pada mode frontend ini.
              </small>
            </div>
          )}

          {error && (
            <p className="cashier-error" role="alert">
              {error}
            </p>
          )}

          <div className="cashier-form-actions">
            <button
              type="submit"
              className="cashier-primary"
            >
              Simpan
            </button>

            <button
              type="button"
              className="cashier-secondary"
              onClick={cancelForm}
            >
              Batal
            </button>
          </div>
        </form>
      )}

      <section className="cashier-list">
        <h2>Daftar Akun Kasir</h2>

        <div className="cashier-table-wrap">
          <table className="cashier-table">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>
              {accounts.length === 0 ? (
                <tr>
                  <td colSpan="5" className="cashier-empty">
                    Belum ada akun kasir.
                  </td>
                </tr>
              ) : (
                accounts.map((account) => (
                  <tr key={account.id}>
                    <td>{account.name}</td>
                    <td>{account.email}</td>
                    <td>Kasir</td>
                    <td>
                      <span
                        className={
                          account.isActive
                            ? "cashier-status active"
                            : "cashier-status inactive"
                        }
                      >
                        {account.isActive
                          ? "Aktif"
                          : "Nonaktif"}
                      </span>
                    </td>
                    <td>
                      <div className="cashier-actions">
                        <button
                          type="button"
                          onClick={() => startEdit(account)}
                        >
                          Edit
                        </button>

                        {account.isActive && (
                          <button
                            type="button"
                            className="cashier-deactivate"
                            onClick={() =>
                              deactivateAccount(account)
                            }
                          >
                            Nonaktifkan
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
