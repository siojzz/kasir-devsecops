
import { useState } from "react";
import Login from "./Login.jsx";
import ProductList from "./components/Productlist.jsx";
import "./App.css";

function App() {
  const [halaman, setHalaman] = useState("login");

  return (
    <>
      <div className="preview-menu">
        <button onClick={() => setHalaman("login")}>
          Login
        </button>

        <button onClick={() => setHalaman("produk")}>
          Daftar Produk
        </button>
      </div>

      {halaman === "login" ? <Login /> : <ProductList />}
    </>
  );
}

export default App;
