import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, Lock, LogIn } from "lucide-react";
import { api } from "../api";

function Login() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      await api.post("/auth/login", formData);
      window.location.href = "/";
    } catch (err) {
      alert(err?.response?.data?.message);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-zinc-900 p-8 rounded-2xl border border-zinc-800"
      >
        <h1 className="text-3xl font-bold text-white mb-2">
          Welcome Back
        </h1>

        <p className="text-zinc-400 mb-6">
          Login to continue
        </p>

        <div className="space-y-4">
          <div className="flex items-center gap-3 bg-zinc-800 rounded-lg px-4 py-3">
            <Mail size={18} className="text-zinc-400" />
            <input
              type="email"
              placeholder="Email"
              className="bg-transparent outline-none flex-1 text-white"
              value={formData.email}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  email: e.target.value,
                })
              }
            />
          </div>

          <div className="flex items-center gap-3 bg-zinc-800 rounded-lg px-4 py-3">
            <Lock size={18} className="text-zinc-400" />
            <input
              type="password"
              placeholder="Password"
              className="bg-transparent outline-none flex-1 text-white"
              value={formData.password}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  password: e.target.value,
                })
              }
            />
          </div>

          <button
            className="w-full bg-white text-black py-3 rounded-lg font-semibold flex justify-center items-center gap-2"
          >
            <LogIn size={18} />
            Login
          </button>
        </div>

        <p className="text-zinc-400 mt-6 text-center">
          Don't have an account?{" "}
          <Link
            to="/signup"
            className="text-white font-medium"
          >
            Sign Up
          </Link>
        </p>
      </form>
    </div>
  );
}

export default Login;