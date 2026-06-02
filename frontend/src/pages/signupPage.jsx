import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { User, Mail, Lock, UserPlus } from "lucide-react";
import { toast } from "react-hot-toast";

import { api } from "../api";

function Signup() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
  });

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);

      await api.post("/auth/signup", formData);

      const authRes = await api.get("/auth/check-auth");

      if (authRes.status === 200) {
        toast.success("Account created successfully");
        window.location.href = "/";
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-zinc-900 p-8 rounded-2xl border border-zinc-800"
      >
        <h1 className="text-3xl font-bold text-white mb-2">
          Create Account
        </h1>

        <p className="text-zinc-400 mb-6">
          Start using the Creator Analyzer
        </p>

        <div className="space-y-4">
          <div className="flex items-center gap-3 bg-zinc-800 rounded-lg px-4 py-3">
            <User size={18} className="text-zinc-400" />
            <input
              type="text"
              placeholder="Name"
              className="bg-transparent outline-none flex-1 text-white"
              value={formData.name}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  name: e.target.value,
                })
              }
            />
          </div>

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
            disabled={loading}
            className="w-full bg-white text-black py-3 rounded-lg font-semibold flex justify-center items-center gap-2 disabled:opacity-50"
          >
            <UserPlus size={18} />
            {loading ? "Creating..." : "Sign Up"}
          </button>
        </div>

        <p className="text-zinc-400 mt-6 text-center">
          Already have an account?{" "}
          <Link
            to="/login"
            className="text-white font-medium"
          >
            Login
          </Link>
        </p>
      </form>
    </div>
  );
}

export default Signup;